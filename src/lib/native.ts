import { Platform } from 'react-native';
import { modelById, type LocalModel } from '@/data/models';
import { mmprojCandidates } from '@/lib/vision';
import { activateNativeLlama, setNativeLlamaModule } from '@/lib/engine';
import { findModelPath, modelSearchFolders, plainPath } from '@/lib/model-files';
import { appModelsPath } from '@/lib/model-import';
import { useSettings } from '@/store/settings';
import type { NativeLlamaModule } from '@/providers/llama';
import { useEngine } from '@/store/engine';
import type { Usage } from '@/types/chat';
import {
  cancel as nativeCancel,
  complete as nativeComplete,
  describeImage as nativeDescribeImage,
  fileSize,
  hasAllFilesAccess,
  generate as nativeGenerate,
  isLlamaNativeAvailable,
  loadModel as nativeLoadModel,
  unloadModel as nativeUnloadModel,
  warm as nativeWarm,
} from '@pyrohorns/llama';

const handles = new Map<string, number>();

/** Carpetas donde realmente se guardan y se buscan los modelos descargados/importados. */
export const searchFolders = () => {
  // Fuera de Android no hay carpetas del teléfono.
  if (Platform.OS === 'web') return [];
  const shared = useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
  return shared ? modelSearchFolders('all', appModelsPath()) : [plainPath(appModelsPath())];
};

/** Ruta real del GGUF según la vía elegida en Modelos (S3), o null si no está. */
export function locateModel(file: string): string | null {
  return findModelPath(file, searchFolders(), (path) => fileSize(path) > 0);
}

/** Ruta real del complemento de visión de un modelo, o null si no está (mismas carpetas que los GGUF). */
export function locateMmproj(model: LocalModel): string | null {
  const folders = searchFolders();
  for (const file of mmprojCandidates(model)) {
    const found = findModelPath(file, folders, (path) => fileSize(path) > 0);
    if (found) return found;
  }
  return null;
}

/** Complemento de un modelo de imágenes que está listo (con su GGUF y su mmproj), o null. */
export function visionReady(modelId: string): string | null {
  const model = modelById(modelId);
  return locateModel(model.file) ? locateMmproj(model) : null;
}

async function resolveModelPath(modelId: string): Promise<string> {
  if (modelId.startsWith('/')) return modelId;
  const model = modelById(modelId);
  const found = locateModel(model.file);
  if (found) return found;
  // El nombre del archivo (.gguf) no le dice nada a quien chatea: se nombra el modelo.
  throw new Error(`Falta el modelo «${model.name}». Descárgalo en Modelos (solo se usan los modelos descargados desde la app).`);
}

export const nativeLlamaModule: NativeLlamaModule = {
  async isAvailable() {
    return isLlamaNativeAvailable();
  },

  async loadModel(modelId, contextTokens, threads) {
    const path = await resolveModelPath(modelId);
    const handle = await nativeLoadModel(path, contextTokens, threads);
    if (handle === 0) throw new Error(`No se pudo cargar ${path}`);
    const id = `${modelId}#${handle}`;
    handles.set(id, handle);
    return id;
  },

  async generate(modelId, messages, options, _signal) {
    const handle = handles.get(modelId);
    if (handle === undefined) throw new Error('Modelo no cargado');
    await nativeGenerate(handle, messages, options.threads ?? 4, options.noThink ?? false, (ev) => {
      switch (ev.type) {
        case 'token':
          options.onEvent({ type: 'token', text: ev.text });
          break;
        case 'usage':
          options.onEvent({ type: 'usage', usage: JSON.parse(ev.usage) as Usage });
          break;
        case 'error':
          options.onEvent({ type: 'error', message: ev.text });
          break;
        case 'done':
          options.onEvent({ type: 'done' });
          break;
      }
    });
  },

  async warm(modelId, messages, threads) {
    const handle = handles.get(modelId);
    if (handle !== undefined) await nativeWarm(handle, messages, threads);
  },

  async complete(modelId, messages, options) {
    const handle = handles.get(modelId);
    if (handle === undefined) return '';
    return nativeComplete(handle, messages, options.threads, options.noThink, options.maxTokens, options.singleLine);
  },

  async describeImage(modelId, mmprojPath, imagePath, prompt, options) {
    const handle = handles.get(modelId);
    if (handle === undefined) throw new Error('Modelo no cargado');
    return nativeDescribeImage(handle, mmprojPath, imagePath, prompt, options.threads, options.maxTokens);
  },

  async cancel(modelId) {
    const handle = handles.get(modelId);
    if (handle !== undefined) await nativeCancel(handle);
  },

  async unloadModel(modelId) {
    const handle = handles.get(modelId);
    if (handle !== undefined) await nativeUnloadModel(handle);
    handles.delete(modelId);
  },
};

export async function registerNativeLlama(): Promise<boolean> {
  if (!(await nativeLlamaModule.isAvailable())) return false;
  setNativeLlamaModule(nativeLlamaModule);
  activateNativeLlama();
  useEngine.getState().setNative(true);
  return true;
}
