/**
 * Elegir archivos con el selector clásico de Android (ACTION_GET_CONTENT): ahí aparecen Google Drive y los gestores de archivos
 * de otras apps. Cada archivo se copia a la caché con ruta normal, salvo con `copy: false`.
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
  // El selector nunca copia: lo haría en el hilo principal y la app se congela con archivos grandes o de la nube.
  const result = await DocumentPicker.getDocumentAsync({ multiple: !!options.multiple, type: options.types ?? ['*/*'], copyToCacheDirectory: false });
  if (result.canceled) return [];
  const docs = result.assets.map((a) => ({ uri: a.uri, name: a.name, size: a.size ?? 0, modified: a.lastModified ?? 0, ...(a.mimeType ? { mime: a.mimeType } : {}) }));
  if (options.copy === false || Platform.OS === 'web') return docs;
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
