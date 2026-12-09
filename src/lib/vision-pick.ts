/**
 * Elegir una imagen con el selector de Android y dejar una copia en la caché de la app con ruta normal: el motor nativo abre
 * archivos, no direcciones `content://`. Si el nombre no dice el formato (algunos proveedores), se acepta y que decida el motor.
 */
import { File, Paths } from 'expo-file-system';
import { plainPath } from '@/lib/model-files';
import { pickDocuments } from '@/lib/pick';
import { isUnreadableImage } from '@/lib/vision';

export const MAX_IMAGE_BYTES = 30 * 1024 * 1024;

export interface PickedImage {
  /** Ruta normal (sin `file://`) de la copia. */
  path: string;
  /** Nombre original, para mostrar. */
  name: string;
}

/** null: el usuario canceló. Lanza con un mensaje claro si el formato no sirve o pesa demasiado. */
export async function pickImage(): Promise<PickedImage | null> {
  const [picked] = await pickDocuments({ types: ['image/*'] });
  return picked ? cacheImage(new File(picked.uri)) : null;
}

/** Copia una imagen (de cualquier carpeta) a la caché con ruta normal. Lanza con un mensaje claro si no sirve. */
export async function cacheImage(source: File): Promise<PickedImage> {
  if (isUnreadableImage(source.name)) throw new Error(`UNREADABLE:${source.name}`);
  if ((source.size ?? 0) > MAX_IMAGE_BYTES) throw new Error('La imagen pesa demasiado (máximo 30 MB).');
  const ext = /\.[A-Za-z0-9]{2,4}$/.exec(source.name)?.[0] ?? '.jpg';
  const copy = new File(Paths.cache, `vision-${Date.now()}${ext}`);
  copy.create({ overwrite: true });
  await copy.write(await source.bytes());
  return { path: plainPath(copy.uri), name: source.name };
}

/** Borra la copia (la imagen original no se toca). */
export function discardImage(path: string): void {
  try {
    new File(`file://${path}`).delete();
  } catch {
    // ya no estaba
  }
}
