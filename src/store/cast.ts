/**
 * La transmisión a la tele. Vive fuera de la pantalla: salir de Transmitir no la corta, y al volver siguen ahí los controles.
 * El aviso en primer plano la mantiene aunque se bloquee el teléfono.
 */
import { castControl, castDiscover, castPlay, castRemux, castSink, castStatus, castStop, type Tv } from '@pyrohorns/llama';
import { create } from 'zustand';
import { keepWorking } from '@/lib/background';
import { attempts, verdict, type CastStatus } from '@/lib/cast-plan';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { castRoute } from '@/lib/notice-route';

export interface CastFile {
  uri: string;
  name: string;
  mime: string;
}

interface Store {
  tvs: Tv[] | null;
  file: CastFile | null;
  busy: string | null;
  playing: { tv: Tv; title: string; image: boolean; /** La tele aún no ha pedido el archivo. */ silent: boolean } | null;
  status: CastStatus | null;
  setFile: (file: CastFile) => void;
  search: () => Promise<void>;
  play: (tv: Tv) => Promise<void>;
  stop: () => Promise<void>;
  refresh: () => Promise<void>;
  control: (action: 'pause' | 'play' | 'seek' | 'volume', value?: number) => Promise<void>;
}

/** Cambia al empezar o detener: lo que estuviera a medias se abandona. */
let run = 0;
let release: (() => void) | null = null;
let stopped = 0;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const readStatus = async () => (await castStatus()) as CastStatus;
const letGo = () => {
  release?.();
  release = null;
};

export const useCast = create<Store>((set, get) => ({
  tvs: null,
  file: null,
  busy: null,
  playing: null,
  status: null,
  setFile: (file) => set({ file }),
  search: async () => {
    set({ busy: 'Buscando televisores en tu wifi…' });
    try {
      const tvs = await castDiscover();
      set({ tvs });
      diag('tele', 'buscar', { dlna: tvs.filter((t) => t.type === 'dlna').length, cast: tvs.filter((t) => t.type === 'cast').length });
    } finally {
      set({ busy: null });
    }
  },
  play: async (tv) => {
    const { file } = get();
    if (!file) return;
    const mine = ++run;
    const current = () => mine === run;
    const image = file.mime.startsWith('image/');
    letGo();
    release = keepWorking(`Transmitiendo a ${tv.name}`, castRoute);
    set({ busy: `Enviando a ${tv.name}…`, playing: null, status: null });
    let failure: unknown;
    let remuxFailure: unknown;
    try {
      const sink = tv.type === 'dlna' ? await castSink(tv).catch(() => '') : '';
      let converted: string | null = null;
      for (const attempt of attempts(tv.type, file.mime, sink)) {
        if (!current()) return;
        try {
          if (attempt.remux && !converted) {
            set({ busy: 'Preparando el video para esta tele (sin perder calidad)…' });
            try {
              converted = await castRemux(file.uri);
            } catch (e) {
              remuxFailure = e;
              throw e;
            }
          }
          if (!current()) return;
          set({ busy: `Enviando a ${tv.name}…` });
          await castPlay(tv, attempt.remux ? converted! : file.uri, attempt.mime, file.name);
          const start = Date.now();
          let result: ReturnType<typeof verdict> = 'wait';
          while (result === 'wait' && current()) {
            await wait(1000);
            result = verdict(await readStatus(), Date.now() - start, image);
          }
          if (!current()) return;
          if (result === 'fail') throw new Error('La tele no pudo reproducir ese formato.');
          stopped = 0;
          set({ playing: { tv, title: file.name, image, silent: result === 'silent' } });
          diag('tele', 'reproducir', { tipo: tv.type, formato: attempt.mime, mp4: attempt.remux ? 1 : 0, sin_pedir: result === 'silent' ? 1 : 0 });
          return;
        } catch (e) {
          failure = e;
          diag('tele', 'fallo', { tipo: tv.type, formato: attempt.mime, mp4: attempt.remux ? 1 : 0, error: errorSummary(e) });
          // Si no hay conexión, probar otros formatos solo hace perder tiempo.
          if (e instanceof Error && e.message.includes('No pude conectar')) break;
        }
      }
      if (!current()) return;
      letGo();
      await castStop().catch(() => {});
      // Lo del MP4 explica mejor por qué no se pudo («el audio no cabe…»).
      throw remuxFailure ?? failure;
    } catch (e) {
      if (current()) letGo();
      throw e;
    } finally {
      if (current()) set({ busy: null });
    }
  },
  stop: async () => {
    run++;
    letGo();
    set({ playing: null, status: null, busy: null });
    await castStop();
  },
  refresh: async () => {
    const { playing } = get();
    if (!playing || get().busy) return;
    const mine = run;
    const status = await readStatus();
    if (mine !== run) return;
    set({ status, playing: playing.silent && status.served > 0 ? { ...playing, silent: false } : playing });
    // Terminó (o se paró con el mando): tres veces seguidas, porque al adelantar algunas teles dicen «parada» un instante.
    stopped = status.state === 'stopped' && status.served > 0 && !playing.image ? stopped + 1 : 0;
    if (stopped >= 3) await get().stop();
  },
  control: async (action, value) => {
    await castControl(action, value);
    await get().refresh();
  },
}));
