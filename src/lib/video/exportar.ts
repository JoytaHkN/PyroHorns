/**
 * P096: exporta un video didáctico a .mp4. Junta lo que hay en el teléfono (la voz propia, las ilustraciones) con el grabador que corre
 * en el Debian de la app (`grabador.ts`): escribe la página y el plan en una carpeta temporal visible para Debian, lo deja grabar y guarda
 * el resultado en Películas → PyroHorns. Sin probar en un teléfono real: la grabación sí se probó de punta a punta en un PC.
 */
import { hasAllFilesAccess, saveMediaToGallery, voiceToFile } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { APP_VOICES, BUNDLED_VOICE } from '@/data/voices';
import { useSettings } from '@/store/settings';
import { keepWorking } from '../background';
import { runJob } from '../linux-job';
import { sanitizeVideoName } from '../cuaderno-video';
import { vocesPodcast } from '../podcast';
import { appVoiceDir, appVoiceInstalled, ensureBundledVoice, pronunciationDir } from '../voice/app-voices';
import { GRABADOR_MJS, lineaDeAvance, planDeEscenas, scriptGrabacion, type PlanGrabacion } from './grabador';
import type { Diagrama, Guion } from './guion';
import { paginaVideo } from './pagina';

/** Donde quedan los videos de las lecciones y los repasos (los de un cuaderno van con los demás de Cuadernos). */
export const VIDEO_DIR = '/sdcard/Documents/PyroHorns/Aprender';
/** Cuadros por segundo: pocos, porque cada uno es una captura de pantalla en el teléfono. */
export const FPS = 8;

const NEED_ACCESS = 'Falta el acceso a los archivos: actívalo en Modelos → «Acceso a todos los archivos» para guardar el video.';
const instaladas = (): string[] => APP_VOICES.filter((v) => v.id === BUNDLED_VOICE || appVoiceInstalled(v.id)).map((v) => v.id);
const sinArchivo = (ruta: string) => ruta.replace(/^file:\/\//, '');

/**
 * Una carpeta de trabajo que el teléfono escribe y Debian lee. Vive en el espacio privado de la app (Debian la ve como `/workspace/…`):
 * crearla en `/sdcard` con `expo-file-system` la rechaza Android («Missing 'WRITE' permission»), aunque el acceso total esté activo.
 * Solo el .mp4 final va a `/sdcard`, y lo escribe Debian.
 */
export interface CarpetaTmp {
  /** Como la ve Debian (para el plan y las órdenes). */
  debian: string;
  /** Como la ve el teléfono (para escribir y borrar). */
  host: string;
}
export function carpetaTemporalVideo(): CarpetaTmp {
  const ws = linuxState('debian').workspace;
  if (!ws) throw new Error('Falta Linux (Debian): instálalo en Explorar → Terminal (se hace una sola vez) para grabar el video.');
  const nombre = `.tmp-video-${Date.now().toString(36)}`;
  const t = { debian: `/workspace/${nombre}`, host: `${ws}/${nombre}` };
  new Directory(`file://${t.host}`).create({ idempotent: true, intermediates: true });
  return t;
}

export interface OpcionesVideo {
  guion: Guion;
  diagrama?: Diagrama | null;
  titulo: string;
  /** Nombre del archivo (sin extensión). */
  nombre: string;
  /** Carpeta donde queda el .mp4 (y cuelga la temporal). */
  carpeta: string;
  /** Subcarpeta de Películas → PyroHorns. */
  galeria: string;
  /** Que la voz del teléfono lea cada escena; sin voz, el video queda mudo. */
  conVoz: boolean;
  /** P128: la ficha de estilo de los videos. */
  estilo?: import("./estilo").EstiloVideo;
  /** Una carpeta de trabajo ya creada (con las ilustraciones dentro): quien la pasa la borra. */
  tmp?: CarpetaTmp;
  avance: (a: { texto: string; parte: number }) => void;
  signal?: AbortSignal;
}

export async function exportarVideo(o: OpcionesVideo): Promise<{ ruta: string; galeria: string }> {
  if (!o.guion.escenas.length) throw new Error('No hay nada que grabar.');
  if (!(useSettings.getState().modelAccess === 'all' && hasAllFilesAccess())) throw new Error(NEED_ACCESS);
  const done = keepWorking('Grabando el video…');
  const propia = !o.tmp;
  const tmp = o.tmp ?? carpetaTemporalVideo();
  let cancelar: (() => void) | null = null;
  const alCortar = () => cancelar?.();
  o.signal?.addEventListener('abort', alCortar, { once: true });
  try {
    if (o.conVoz) {
      await ensureBundledVoice();
      const [voz] = vocesPodcast(['Luis'], instaladas());
      const speed = useSettings.getState().speechRate || 1;
      for (const [i, e] of o.guion.escenas.entries()) {
        if (o.signal?.aborted) throw new Error('Cancelado.');
        o.avance({ texto: `Leyendo con la voz: escena ${i + 1} de ${o.guion.escenas.length}`, parte: (i / o.guion.escenas.length) * 0.25 });
        await voiceToFile(appVoiceDir(voz!.voz), pronunciationDir(), e.narracion || '…', voz!.sid, speed, `${tmp.host}/v${i}.wav`);
        if (e.kind === 'tarjeta') await voiceToFile(appVoiceDir(voz!.voz), pronunciationDir(), e.despues.texto, voz!.sid, speed, `${tmp.host}/w${i}.wav`);
      }
    }
    const salida = `${o.carpeta}/${sanitizeVideoName(o.nombre)}.mp4`;
    const escribir = async (nombre: string, texto: string) => {
      const f = new File(`file://${tmp.host}/${nombre}`);
      f.create({ overwrite: true, intermediates: true });
      await f.write(texto);
    };
    await escribir('pagina.html', paginaVideo({ guion: o.guion, diagrama: o.diagrama ?? null, modo: 'grabar', titulo: o.titulo, ...(o.estilo ? { estilo: o.estilo } : {}) }));
    await escribir('grabar.mjs', GRABADOR_MJS);
    const plan: PlanGrabacion = { pagina: `${tmp.debian}/pagina.html`, salida, tmp: tmp.debian, fps: FPS, chromium: '/usr/bin/chromium', escenas: planDeEscenas(o.guion, tmp.debian, o.conVoz) };
    await escribir('plan.json', JSON.stringify(plan));
    o.avance({ texto: 'Grabando el video… (tarda; sigue aunque salgas de la app)', parte: 0.27 });
    const { code, output } = await runJob(
      scriptGrabacion({ tmp: tmp.debian }),
      true,
      'Grabando el video…',
      (linea) => {
        const v = lineaDeAvance(linea);
        if (v?.percent != null) o.avance({ texto: v.detail || 'Grabando el video…', parte: 0.27 + (v.percent / 100) * 0.7 });
      },
      (c) => (cancelar = c),
      { describe: lineaDeAvance },
    );
    if (o.signal?.aborted) throw new Error('Cancelado.');
    if (code !== 0) throw new Error(`No se pudo grabar el video. ${output.split('\n').slice(-4).join(' ').slice(0, 220)}`);
    o.avance({ texto: 'Guardando en la galería…', parte: 0.98 });
    const galeria = await saveMediaToGallery(salida, 'video/mp4', o.galeria).catch(() => `file://${salida}`);
    return { ruta: sinArchivo(salida), galeria };
  } finally {
    o.signal?.removeEventListener('abort', alCortar);
    if (propia) {
      try {
        const d = new Directory(`file://${tmp.host}`);
        if (d.exists) d.delete();
      } catch {
        // Debian la borra cuando termina bien; si no, queda una carpeta oculta pequeña.
      }
    }
    done();
  }
}
