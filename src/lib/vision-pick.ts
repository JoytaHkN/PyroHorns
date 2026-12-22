/**
 * Elegir una imagen con el selector de Android y dejar una copia en la caché de la app con ruta normal: el motor nativo abre
 * archivos, no direcciones `content://`. Si el nombre no dice el formato (algunos proveedores), se acepta y que decida el motor.
 */
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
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

/**
 * Abre la cámara cuando lo pide el chat normal (P20: acceso de cámara, aprobado por el usuario, siempre con confirmación —
 * aquí la confirmación es la propia cámara del teléfono, que el usuario ve y dispara). null: canceló o no dio el permiso.
 */
export async function takePhoto(): Promise<PickedImage | null> {
  const allowed = await ImagePicker.requestCameraPermissionsAsync();
  if (!allowed.granted) throw new Error('Sin permiso de cámara: actívalo en los ajustes del teléfono.');
  const shot = await ImagePicker.launchCameraAsync({ quality: 0.8 });
  if (shot.canceled || !shot.assets[0]) return null;
  const asset = shot.assets[0];
  return cacheImage(new File(asset.uri));
}

/** Abre la galería del teléfono y deja una copia en caché con ruta normal. null: canceló. */
export async function pickGallery(): Promise<PickedImage | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (picked.canceled || !picked.assets[0]) return null;
  return cacheImage(new File(picked.assets[0]!.uri));
}

/** Varias imágenes de cualquier carpeta (selector de archivos). Vacío: canceló. */
export async function pickImages(): Promise<PickedImage[]> {
  const picked = await pickDocuments({ types: ['image/*'], multiple: true });
  const out: PickedImage[] = [];
  for (const d of picked) out.push(await cacheImage(new File(d.uri)));
  return out;
}

/** Varias imágenes de la galería. Vacío: canceló. */
export async function pickGalleryMany(): Promise<PickedImage[]> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsMultipleSelection: true });
  if (picked.canceled) return [];
  const out: PickedImage[] = [];
  for (const a of picked.assets) out.push(await cacheImage(new File(a.uri)));
  return out;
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

/** La imagen como `data:…;base64,…`, que es como la reciben Mi PC y los modelos en la nube. */
export async function readImageDataUrl(path: string): Promise<string> {
  const ext = /\.([A-Za-z0-9]{2,4})$/.exec(path)?.[1]?.toLowerCase() ?? 'jpg';
  const mime = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${await new File(`file://${path}`).base64()}`;
}

/** Biblioteca donde caen los documentos adjuntados desde el chat. */
export const CHAT_DOCS_LIBRARY = 'Adjuntos del chat';
