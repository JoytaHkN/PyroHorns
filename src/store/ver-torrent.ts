/**
 * P131: «Ver mientras baja» (EXPERIMENTAL). Vive fuera de las pantallas: salir de ellas no corta lo que se está viendo. Arranca
 * WebTorrent en Debian, abre su dirección en la tele elegida (adb) y vigila: si se queda pegado, cambia solo a «bajar primero» (aria2) y
 * lo avisa. También se puede cambiar a mano en cualquier momento.
 */
import { linuxRun } from '@pyrohorns/llama/src/terminal';
import { create } from 'zustand';
import { abrirVideoTvScript, REPRODUCTORES_TV, type Tv } from '@/lib/control-tv';
import { Alert } from '@/components/dialog';
import { runJob } from '@/lib/linux-job';
import { fromIncoming, type Source } from '@/lib/torrents';
import { decidirCambio, leerWebtorrent, urlParaRed, verTorrentScript, type Muestra } from '@/lib/ver-torrent';
import { useTorrents } from './torrents';

export type Fase = 'inactivo' | 'preparando' | 'buscando' | 'viendo' | 'cambiando';

interface State {
  fase: Fase;
  nombre: string;
  tv: string;
  bajado: number;
  total: number;
  velocidad: number;
  conectados: number;
  mensaje: string;
  /** Reproductor de la tele (ver `REPRODUCTORES_TV`). */
  reproductor: string;
  setReproductor: (id: string) => void;
  iniciar: (id: string, tv: Tv, share?: boolean) => Promise<void>;
  /** A bajar primero (aria2), con su motivo; sin motivo es a pedido del usuario. */
  cambiarABajar: (motivo?: string) => void;
  detener: () => void;
}

let cortar: (() => void) | null = null;
let vigia: ReturnType<typeof setInterval> | null = null;
let fuente: Source | null = null;
let muestras: Muestra[] = [];
let inicio = 0;
let servidorDesde: number | null = null;
let abierto = false;
let generacion = 0;

const limpiar = () => {
  if (vigia) clearInterval(vigia);
  vigia = null;
  cortar?.();
  cortar = null;
};

export const useVerTorrent = create<State>((set, get) => ({
  fase: 'inactivo',
  nombre: '',
  tv: '',
  bajado: 0,
  total: 0,
  velocidad: 0,
  conectados: 0,
  mensaje: '',
  reproductor: 'auto',
  setReproductor: (reproductor) => set({ reproductor }),

  detener: () => {
    generacion++;
    limpiar();
    set({ fase: 'inactivo', mensaje: '', velocidad: 0 });
  },

  cambiarABajar: (motivo) => {
    const f = fuente;
    if (!f || get().fase === 'inactivo') return;
    generacion++;
    limpiar();
    useTorrents.getState().add([f], { transmitir: true });
    const texto = `${motivo ? `Cambié a bajar primero porque ${motivo}.` : 'Cambié a bajar primero.'} Cuando termine, el video aparece con «▶ Ver en la tele».`;
    set({ fase: 'inactivo', mensaje: texto, velocidad: 0 });
    Alert.alert('Torrent', texto);
  },

  iniciar: async (id, tv, share = false) => {
    const src = fromIncoming(id);
    if (!src) throw new Error('Pega un enlace magnet, el código del torrent o la dirección de su .torrent.');
    get().detener();
    const mia = ++generacion;
    fuente = src;
    muestras = [];
    inicio = Date.now();
    servidorDesde = null;
    abierto = false;
    let ip = '';
    let urlRed: string | null = null;
    set({ fase: 'preparando', nombre: src.name, tv: tv.nombre, bajado: 0, total: 0, velocidad: 0, conectados: 0, mensaje: 'Preparando (la primera vez instala WebTorrent, unos 100 MB)…' });

    const abrirEnTv = async () => {
      if (abierto || !urlRed || mia !== generacion) return;
      abierto = true;
      const paquete = REPRODUCTORES_TV.find((r) => r.id === get().reproductor)?.paquete ?? '';
      try {
        const raw = await linuxRun(abrirVideoTvScript(tv.direccion, urlRed, paquete), share, 20);
        if (/Error|unable|No activity/i.test(raw)) get().cambiarABajar('la tele no pudo abrirlo (instala VLC o Kodi en ella)');
        else set({ fase: 'viendo', mensaje: 'Viéndose en la tele. Si se queda pegado, cambio solo a bajar primero.' });
      } catch (e) {
        get().cambiarABajar(`no se pudo abrir en la tele (${e instanceof Error ? e.message : 'error'})`);
      }
    };

    vigia = setInterval(() => {
      if (mia !== generacion) return;
      const d = decidirCambio({ ahora: Date.now(), inicio, servidorDesde, muestras, terminado: get().total > 0 && get().bajado >= get().total });
      if (d.cambiar) get().cambiarABajar(d.motivo);
    }, 5000);

    void runJob(
      verTorrentScript(src.uri),
      share,
      'Viendo un torrent en la tele…',
      (linea) => {
        if (mia !== generacion) return;
        const e = leerWebtorrent(linea);
        if (e.error) {
          limpiar();
          set({ fase: 'inactivo', mensaje: e.error });
          return;
        }
        if (e.ip) ip = e.ip;
        if (e.servidor && servidorDesde === null) {
          servidorDesde = Date.now();
          urlRed = ip ? urlParaRed(e.servidor, ip) : null;
          set({ fase: 'buscando', mensaje: 'Buscando quién lo comparte…' });
        }
        if (e.bajado !== undefined) {
          muestras = [...muestras, { t: Date.now(), bajado: e.bajado, conectados: e.conectados ?? get().conectados }].filter((m) => Date.now() - m.t < 120_000);
          set({ bajado: e.bajado, total: e.total ?? get().total, velocidad: e.velocidad ?? 0 });
          // Con un poco ya bajado, la tele lo abre: el resto llega a medida que lo pide.
          if (e.bajado >= 1_000_000) void abrirEnTv();
        }
        if (e.conectados !== undefined) set({ conectados: e.conectados });
      },
      (c) => {
        cortar = c;
      },
    )
      .then((r) => {
        if (mia !== generacion) return;
        limpiar();
        set({ fase: 'inactivo', mensaje: r.code === 0 || r.code === 130 ? '' : 'Se cerró la transmisión del torrent.' });
      })
      .catch((e: unknown) => {
        if (mia !== generacion) return;
        limpiar();
        set({ fase: 'inactivo', mensaje: e instanceof Error ? e.message : 'No se pudo empezar.' });
      });
  },
}));
