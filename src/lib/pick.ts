/**
 * Elegir archivos con el selector clásico de Android (ACTION_GET_CONTENT): ahí aparecen Google Drive y los gestores de archivos
 * de otras apps. Cada archivo se copia a la caché con ruta normal.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, Paths } from 'expo-file-system';

export interface PickedDoc {
  /** `file://…` en la caché de la app. */
  uri: string;
  name: string;
  size: number;
  modified: number;
  mime?: string;
}

export async function pickDocuments(options: { multiple?: boolean; types?: string[] } = {}): Promise<PickedDoc[]> {
  const result = await DocumentPicker.getDocumentAsync({ multiple: !!options.multiple, type: options.types ?? ['*/*'], copyToCacheDirectory: true });
  if (result.canceled) return [];
  return result.assets.map((a) => ({ uri: a.uri, name: a.name, size: a.size ?? 0, modified: a.lastModified ?? 0, ...(a.mimeType ? { mime: a.mimeType } : {}) }));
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
