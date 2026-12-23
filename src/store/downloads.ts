/** Descargas de modelos (P44): hasta 3 a la vez; siguen aunque se salga de la pantalla (P41). */
import { Directory, File } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DOWNLOADS, downloadUrl } from '@/data/downloads';
import { modelById, type LocalModel } from '@/data/models';
import type { DoneInfo } from '@/lib/background';
import { keepWorking } from '@/lib/background';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { appModelsPath } from '@/lib/model-import';
import { addDownloadListener, cancelDownload, downloadFile, fileSha256, hasAllFilesAccess } from '@pyrohorns/llama';
import { useSettings } from './settings';
import { persistStorage } from './storage';

export interface ActiveDownload {
  id: string;
  done: number;
  total: number;
  checking: boolean;
}

/** Más de esto y el ancho de banda del teléfono se reparte sin que avance ninguna. */
const MAX_CONCURRENT = 3;

interface DownloadsState {
  /** Una entrada por descarga en curso o comprobándose; varias a la vez (hasta MAX_CONCURRENT). No se guarda. */
  active: Record<string, ActiveDownload>;
  error: string | null;
  /** Modelos cuya huella no coincidió (S12-B). */
  unverified: string[];
}

export const useDownloads = create<DownloadsState>()(
  persist((): DownloadsState => ({ active: {}, error: null, unverified: [] }), {
    name: 'pyrohorns-downloads',
    storage: persistStorage,
    version: 1,
    partialize: ({ unverified }) => ({ unverified }),
  }),
);

/** `id` → ruta del archivo en curso; para poder cancelar una descarga concreta. */
const destinations: Record<string, string> = {};
/** Ids ya encolados o en curso: evita duplicar una descarga si se llama dos veces con el mismo modelo. */
const inflight = new Set<string>();
/** Descargas pedidas que esperan un puesto libre. */
const queue: (() => void)[] = [];
let running = 0;

/** Donde la app ya busca los modelos: la carpeta del proyecto si hay acceso a todo (S3), o la suya. */
function folder(): string {
  if (useSettings.getState().modelAccess === 'all' && hasAllFilesAccess()) return SHARED_MODELS_DIR;
  const own = appModelsPath();
  new Directory(`file://${own}`).create({ idempotent: true, intermediates: true });
  return own;
}

/** Corre la siguiente en espera si hay un puesto libre. */
function runQueue(): void {
  while (running < MAX_CONCURRENT && queue.length) {
    const next = queue.shift()!;
    running++;
    next();
  }
}

/** La descarga en sí, ya con su puesto asegurado. */
async function run(id: string, url: string, file: string, bytes: number, sha256: string): Promise<void> {
  const set = useDownloads.setState;
  set((s) => ({ active: { ...s.active, [id]: { id, done: 0, total: bytes, checking: false } }, error: null }));
  const done = keepWorking('Descargando un modelo…');
  const destination = `${folder()}/${file}`;
  // Si el archivo ya existe con la huella correcta, no se vuelve a bajar.
  try {
    const f = new File(`file://${destination}`);
    if (f.exists && f.size === bytes && (await fileSha256(destination)) === sha256) {
      set((s) => { const { [id]: _, ...rest } = s.active; return { active: rest }; });
      return;
    }
  } catch { /* sigue con la descarga */ }
  destinations[id] = destination;
  const off = addDownloadListener((e) => {
    if (e.path !== destination) return;
    set((s) => (s.active[id] ? { active: { ...s.active, [id]: { id, done: e.done, total: e.total || bytes, checking: false } } } : s));
  });
  // Lo que se cuenta en el aviso «terminó»: sin valor = la detuviste tú.
  let result: DoneInfo = { skip: true };
  try {
    if (!(await downloadFile(url, destination))) return;
    set((s) => ({ active: { ...s.active, [id]: { id, done: bytes, total: bytes, checking: true } } }));
    const ok = (await fileSha256(destination)) === sha256;
    set((s) => ({ unverified: [...s.unverified.filter((x) => x !== id), ...(ok ? [] : [id])] }));
    result = { title: `Descarga lista · ${file}`, text: ok ? 'Descargada y verificada. Ya puedes usarla en Modelos.' : 'Descargada, pero la huella no coincide: revísala en Modelos.', failed: !ok };
  } catch (e) {
    set({ error: errorSummary(e) });
    result = { title: `Falló la descarga · ${file}`, text: errorSummary(e), failed: true };
  } finally {
    off();
    done(result);
    delete destinations[id];
    set((s) => {
      const { [id]: _drop, ...rest } = s.active;
      return { active: rest };
    });
  }
}

/** Baja un archivo a la carpeta de modelos y comprueba su huella (S12-B). Varias llamadas corren a la vez (hasta MAX_CONCURRENT). */
async function fetchFile(id: string, url: string, file: string, bytes: number, sha256: string): Promise<void> {
  if (inflight.has(id)) return;
  inflight.add(id);
  try {
    await new Promise<void>((resolve) => {
      queue.push(() => {
        void run(id, url, file, bytes, sha256).finally(() => {
          running--;
          resolve();
          runQueue();
        });
      });
      runQueue();
    });
  } finally {
    inflight.delete(id);
  }
}

export async function downloadModel(id: string): Promise<void> {
  const source = DOWNLOADS[id];
  if (!source) return;
  const model = modelById(id);
  await fetchFile(id, downloadUrl(source, model.file), model.file, model.bytes, source.sha256);
}

/** Identificador de la descarga de un complemento: varios modelos comparten el mismo archivo. */
export const mmprojDownloadId = (m: LocalModel): string => `mmproj:${m.mmproj?.file}`;

/** El complemento de visión de un modelo (antes solo se abría su página en el navegador). */
export async function downloadMmproj(m: LocalModel): Promise<void> {
  const p = m.mmproj;
  if (p) await fetchFile(mmprojDownloadId(m), p.url, p.file, p.bytes, p.sha256);
}

/** Detiene una descarga por su identificador; lo bajado se conserva y se continúa la próxima vez. */
export function stopDownload(id: string): void {
  const destination = destinations[id];
  if (destination) cancelDownload(destination);
}

/** Baja un archivo cualquiera de un repositorio de Hugging Face (Explorar): la huella la da el propio repositorio (S12-B). */
export async function downloadFromHub(repo: string, path: string, bytes: number, sha256: string): Promise<void> {
  const name = path.split('/').pop()!;
  await fetchFile(`hf:${repo}/${name}`, `https://huggingface.co/${repo}/resolve/main/${path.split('/').map(encodeURIComponent).join('/')}`, name, bytes, sha256);
}
