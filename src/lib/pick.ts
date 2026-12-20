/**
 * Elegir archivos con el chooser del sistema: en Android muestra todos los gestores de archivos instalados
 * (ACTION_GET_CONTENT con createChooser). En web cae a expo-document-picker.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export interface PickedDoc {
  /** `file://…` en la caché de la app; `content://…` si no se copió. */
  uri: string;
  name: string;
  size: number;
  modified: number;
  mime?: string;
}

export async function pickDocuments(options: { multiple?: boolean; types?: string[]; copy?: boolean } = {}): Promise<PickedDoc[]> {
  if (Platform.OS === 'android') {
    return pickWithChooser(options);
  }
  // Web: usa expo-document-picker (no hay módulo nativo).
  const result = await DocumentPicker.getDocumentAsync({ multiple: !!options.multiple, type: options.types ?? ['*/*'], copyToCacheDirectory: false });
  if (result.canceled) return [];
  return result.assets.map((a) => ({ uri: a.uri, name: a.name, size: a.size ?? 0, modified: a.lastModified ?? 0, ...(a.mimeType ? { mime: a.mimeType } : {}) }));
}

async function pickWithChooser(options: { multiple?: boolean; types?: string[]; copy?: boolean }): Promise<PickedDoc[]> {
  const type = options.types?.[0] ?? '*/*';
  // Solo en Android: el módulo nativo no existe en el escritorio y, importado arriba, tumbaba la app al abrirla.
  const Native = (require('@pyrohorns/llama/src/PyroHornsLlama') as typeof import('@pyrohorns/llama/src/PyroHornsLlama')).default;
  const json = await Native.pickFileChooser(type, !!options.multiple);
  if (!json) return [];
  const items = JSON.parse(json) as { uri: string; name?: string; size?: number; mimeType?: string }[];
  const docs: PickedDoc[] = items.map((i) => ({
    uri: i.uri,
    name: i.name ?? 'archivo',
    size: i.size ?? 0,
    modified: 0,
    ...(i.mimeType ? { mime: i.mimeType } : {}),
  }));
  if (options.copy === false) return docs;
  return copyToCache(docs);
}

async function copyToCache(docs: PickedDoc[]): Promise<PickedDoc[]> {
  const dir = new Directory(Paths.cache, 'DocumentPicker');
  dir.create({ idempotent: true, intermediates: true });
  const copied: PickedDoc[] = [];
  for (const doc of docs) {
    const extension = doc.name.match(/\.[A-Za-z0-9]{1,8}$/)?.[0] ?? '';
    const target = new File(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`);
    await new File(doc.uri).copy(target);
    copied.push({ ...doc, uri: target.uri });
  }
  return copied;
}

/** Borra las copias de lo elegido (los originales no se tocan). */
export function clearPicked(): void {
  try {
    const dir = new Directory(Paths.cache, 'DocumentPicker');
    if (dir.exists) dir.delete();
  } catch {
    // la caché la limpia Android igualmente
  }
}
