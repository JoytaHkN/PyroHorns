/** Descargas de modelos (P44): una a la vez; sigue aunque se salga de la pantalla (P41). */
import { Directory } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DOWNLOADS, downloadUrl } from '@/data/downloads';
import { modelById } from '@/data/models';
import { keepWorking } from '@/lib/background';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { appModelsPath } from '@/lib/model-import';
import { addDownloadListener, cancelDownload, downloadFile, fileSha256, hasAllFilesAccess } from '@pyrohorns/llama';
import { useSettings } from './settings';
import { persistStorage } from './storage';

interface DownloadsState {
  /** Modelo que se está descargando o comprobando. No se guarda. */
  active: { id: string; done: number; total: number; checking: boolean } | null;
  error: string | null;
  /** Modelos cuya huella no coincidió (S12-B). */
  unverified: string[];
}

export const useDownloads = create<DownloadsState>()(
  persist((): DownloadsState => ({ active: null, error: null, unverified: [] }), {
    name: 'pyrohorns-downloads',
    storage: persistStorage,
    version: 1,
    partialize: ({ unverified }) => ({ unverified }),
  }),
);

let destination = '';

/** Donde la app ya busca los modelos: la carpeta del proyecto si hay acceso a todo (S3), o la suya. */
function folder(): string {
  if (useSettings.getState().modelAccess === 'all' && hasAllFilesAccess()) return SHARED_MODELS_DIR;
  const own = appModelsPath();
  new Directory(`file://${own}`).create({ idempotent: true, intermediates: true });
  return own;
}

export async function downloadModel(id: string): Promise<void> {
  const source = DOWNLOADS[id];
  if (!source || useDownloads.getState().active) return;
  const model = modelById(id);
  const set = useDownloads.setState;
  set({ active: { id, done: 0, total: model.bytes, checking: false }, error: null });
  const done = keepWorking('Descargando un modelo…');
  const off = addDownloadListener((e) => {
    if (e.path === destination) set({ active: { id, done: e.done, total: e.total || model.bytes, checking: false } });
  });
  try {
    destination = `${folder()}/${model.file}`;
    if (!(await downloadFile(downloadUrl(source, model.file), destination))) return;
    set({ active: { id, done: model.bytes, total: model.bytes, checking: true } });
    const ok = (await fileSha256(destination)) === source.sha256;
    set((s) => ({ unverified: [...s.unverified.filter((x) => x !== id), ...(ok ? [] : [id])] }));
  } catch (e) {
    set({ error: errorSummary(e) });
  } finally {
    off();
    done();
    set({ active: null });
  }
}

/** Detiene la descarga; lo bajado se conserva y se continúa la próxima vez. */
export function stopDownload(): void {
  if (destination) cancelDownload(destination);
}
