/**
 * Conecta la lectura de videos (`video-texto.ts`) con el teléfono: ffmpeg en el Debian de la app (`linuxRun`), los archivos del
 * proyecto (expo-file-system, con la ruta del teléfono), el OCR (lo pasa `ocr.ts`, para no importarlo aquí) y el dictado.
 * Sin cambios en Kotlin: todo lo que hace falta ya existe.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { ATTACH_DIR } from './attachments';
import { keepWorking } from './background';
import { runJob } from './linux-job';
import { dictationReady, transcribeFile } from './transcribe-file';
import {
  CACHE_FILE,
  CANCEL_FILE,
  FFMPEG_INSTALL_SCRIPT,
  VIDEO_READ_BUDGET_MS,
  debianPath,
  ffmpegInstallLabel,
  isFrameFile,
  readVideos,
  reasonOf,
  type VideoEngine,
  type VideoRead,
  type VideoReadOptions,
} from './video-texto';
import { useSettings } from '@/store/settings';

/** Igual que el Taller: Debian ve `/sdcard` solo con «Todo el almacenamiento» (S3). */
const share = (): boolean => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();

/** El OCR de unas imágenes (rutas del teléfono), en orden: lo da `ocr.ts`. */
export type FrameOcr = (
  files: { name: string; path: string }[],
  label: (index: number, total: number) => string,
  progress: (label: string) => void,
  stopped: () => boolean,
) => Promise<{ text: string | null; why?: string }[]>;

let installing: Promise<string | null> | null = null;
let installLine = '';

/**
 * Instala ffmpeg una sola vez aunque lo pidan dos lecturas a la vez. Va como trabajo de Linux (sale en Transferencias y sigue con la
 * app en segundo plano). «Enviar ya» deja de esperarlo pero no lo corta: cortar apt a medias deja dpkg roto; termina solo y el
 * próximo video ya lo usa.
 */
function installFfmpeg(progress: (label: string) => void, stopped: () => boolean): Promise<string | null> {
  installing ??= runJob(FFMPEG_INSTALL_SCRIPT, share(), 'Instalando ffmpeg para leer videos…', (line) => {
    installLine = line.replace(/\s+/g, ' ').trim().slice(0, 70);
  })
    .then((r) => (r.code === 0 ? null : r.output.split('\n').map((l) => l.trim()).filter(Boolean).slice(-2).join(' ').slice(0, 160) || `código ${r.code}`))
    .catch((e: unknown) => reasonOf(e))
    .finally(() => {
      installing = null;
    });
  const job = installing;
  return new Promise((resolve) => {
    let over = false;
    const tick = setInterval(() => {
      if (over) return;
      if (stopped()) {
        over = true;
        clearInterval(tick);
        resolve('sigue instalándose en segundo plano; el próximo video ya se leerá con él');
        return;
      }
      progress(`${ffmpegInstallLabel()}${installLine ? ` ${installLine}` : ''}`);
    }, 1000);
    void job.then((r) => {
      if (over) return;
      over = true;
      clearInterval(tick);
      resolve(r);
    });
  });
}

function engineFor(root: string, ocr: FrameOcr): VideoEngine {
  const uri = (rel: string) => `file://${root}/${rel}`;
  return {
    run: (script, seconds) => linuxRun(script, share(), seconds),
    install: installFfmpeg,
    frameCount: (dir) => {
      try {
        const d = new Directory(uri(dir));
        return d.exists ? d.list().filter((f) => f instanceof File && isFrameFile(f.name)).length : 0;
      } catch {
        return 0;
      }
    },
    cancel: (dir) => {
      try {
        new Directory(uri(dir)).create({ intermediates: true, idempotent: true });
        // Síncrona: la marca tiene que existir antes de que el script de ffmpeg mire por última vez (la escritura asíncrona no se espera aquí).
        new File(uri(`${dir}/${CANCEL_FILE}`)).writeSync('1');
      } catch {
        // si no se puede escribir, el tope de `linuxRun` lo corta igual
      }
    },
    uncancel: (dir) => {
      try {
        const f = new File(uri(`${dir}/${CANCEL_FILE}`));
        if (f.exists) f.delete();
      } catch {
        // nada que quitar
      }
    },
    remove: (dir) => {
      try {
        const d = new Directory(uri(dir));
        if (d.exists) d.delete();
      } catch {
        // se queda; la próxima lectura la rehace
      }
    },
    size: (name) => {
      try {
        const f = new File(uri(`${ATTACH_DIR}/${name}`));
        return f.exists ? (f.size ?? null) : null;
      } catch {
        return null;
      }
    },
    readCache: (dir) => {
      try {
        const f = new File(uri(`${dir}/${CACHE_FILE}`));
        return f.exists ? f.textSync() : null;
      } catch {
        return null;
      }
    },
    writeCache: (dir, json) => new File(uri(`${dir}/${CACHE_FILE}`)).writeSync(json),
    ocr: (files, label, progress, stopped) => ocr(files.map((f) => ({ name: f, path: `${root}/${f}` })), label, progress, stopped),
    dictationReady,
    transcribe: (name, onPart, stopped) => transcribeFile(uri(`${ATTACH_DIR}/${name}`), (done, total, seconds) => onPart(done, total, seconds), stopped),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

/**
 * Lee los videos adjuntos de un mensaje (rutas del teléfono, todas del mismo proyecto). Nunca lanza. Mientras dura, la app se
 * mantiene despierta (como un trabajo corto) para que no la duerma Android si se cambia de app.
 */
export async function readAttachedVideos(files: { name: string; path: string }[], options: VideoReadOptions & { ocr: FrameOcr }): Promise<VideoRead[]> {
  if (!files.length) return [];
  const suffix = `/${ATTACH_DIR}/${files[0]!.name}`;
  const root = files[0]!.path.endsWith(suffix) ? files[0]!.path.slice(0, -suffix.length) : files[0]!.path.replace(/\/[^/]*\/[^/]*\/[^/]*$/, '');
  let project: string | null = null;
  let unavailable = 'Debian no ve la carpeta del proyecto (está fuera de /workspace y de /sdcard)';
  try {
    const debian = linuxState('debian');
    if (debian.installed) project = debianPath(root, debian.workspace);
    else unavailable = 'Linux (Debian) no está instalado en la app';
  } catch (e) {
    unavailable = `no se pudo consultar Debian (${reasonOf(e)})`;
  }
  const release = keepWorking('Leyendo el video adjunto…', '', { notify: false, maxMs: VIDEO_READ_BUDGET_MS + 15 * 60_000 });
  try {
    return await readVideos(
      files.map((f) => f.name),
      project,
      engineFor(root, options.ocr),
      { ...options, unavailable },
    );
  } finally {
    release({ skip: true });
  }
}
