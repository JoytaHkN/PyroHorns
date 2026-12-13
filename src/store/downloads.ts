/** Descargas de modelos (P44): una a la vez; sigue aunque se salga de la pantalla (P41). */
import { Directory } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DOWNLOADS, downloadUrl } from '@/data/downloads';
import { modelById, type LocalModel } from '@/data/models';
import { Alert } from '@/components/dialog';
import { keepWorking } from '@/lib/background';
import { meteredDecision } from '@/lib/metered';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { appModelsPath } from '@/lib/model-import';
import { addDownloadListener, cancelDownload, downloadFile, fileSha256, hasAllFilesAccess, isMetered } from '@pyrohorns/llama';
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

const confirmData = (bytes: number) =>
  new Promise<boolean>((resolve) =>
    Alert.alert('Estás con datos móviles', `La descarga pesa ${(bytes / 1e9).toFixed(1).replace('.', ',')} GB.`, [
      { text: 'Ahora no', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Descargar', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );

/** Donde la app ya busca los modelos: la carpeta del proyecto si hay acceso a todo (S3), o la suya. */
function folder(): string {
  if (useSettings.getState().modelAccess === 'all' && hasAllFilesAccess()) return SHARED_MODELS_DIR;
  const own = appModelsPath();
  new Directory(`file://${own}`).create({ idempotent: true, intermediates: true });
  return own;
}

/** Baja un archivo a la carpeta de modelos y comprueba su huella (S12-B). `id` identifica la barra de progreso. */
async function fetchFile(id: string, url: string, file: string, bytes: number, sha256: string): Promise<void> {
  if (useDownloads.getState().active) return;
  // Con datos móviles se pregunta, se espera al wifi o se baja, según lo elegido en Ajustes.
  const decision = meteredDecision(useSettings.getState().mobileData, isMetered(), bytes);
  if (decision === 'wait') return Alert.alert('Esperando wifi', 'Estás con datos móviles y elegiste bajar los modelos solo con wifi (Ajustes → Descargas).');
  if (decision === 'ask' && !(await confirmData(bytes))) return;
  if (useDownloads.getState().active) return;
  const set = useDownloads.setState;
  set({ active: { id, done: 0, total: bytes, checking: false }, error: null });
  const done = keepWorking('Descargando un modelo…');
  const off = addDownloadListener((e) => {
    if (e.path === destination) set({ active: { id, done: e.done, total: e.total || bytes, checking: false } });
  });
  try {
    destination = `${folder()}/${file}`;
    if (!(await downloadFile(url, destination))) return;
    set({ active: { id, done: bytes, total: bytes, checking: true } });
    const ok = (await fileSha256(destination)) === sha256;
    set((s) => ({ unverified: [...s.unverified.filter((x) => x !== id), ...(ok ? [] : [id])] }));
  } catch (e) {
    set({ error: errorSummary(e) });
  } finally {
    off();
    done();
    set({ active: null });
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

/** Detiene la descarga; lo bajado se conserva y se continúa la próxima vez. */
export function stopDownload(): void {
  if (destination) cancelDownload(destination);
}

/** Baja un archivo cualquiera de un repositorio de Hugging Face (Explorar): la huella la da el propio repositorio (S12-B). */
export async function downloadFromHub(repo: string, path: string, bytes: number, sha256: string): Promise<void> {
  const name = path.split('/').pop()!;
  await fetchFile(`hf:${repo}/${name}`, `https://huggingface.co/${repo}/resolve/main/${path.split('/').map(encodeURIComponent).join('/')}`, name, bytes, sha256);
}
