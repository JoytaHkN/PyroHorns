/**
 * Imágenes que el usuario manda en el chat general: se guardan una copia privada en la app (junto al id del mensaje) para poder
 * verlas como miniatura y ampliarlas después. No van a la base de datos ni salen del teléfono; se borran con la conversación.
 */
import { Directory, File, Paths } from 'expo-file-system';

const EXTS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic'];
const dir = () => new Directory(Paths.document, 'imagenes-chat');

/** Copia la imagen junto al mensaje. Si no se puede, el mensaje queda sin miniatura (como antes). */
export function saveChatImage(messageId: string, path: string): void {
  try {
    const ext = (/\.([A-Za-z0-9]{2,4})$/.exec(path)?.[1] ?? 'jpg').toLowerCase();
    const folder = dir();
    if (!folder.exists) folder.create({ intermediates: true });
    // `copy` es asíncrona en este expo-file-system: su fallo escaparía del try y la miniatura podría no estar aún al pintarla.
    new File(`file://${path}`).copySync(new File(folder, `${messageId}.${EXTS.includes(ext) ? ext : 'jpg'}`));
  } catch {
    // Sin copia no hay miniatura; el chat sigue funcionando.
  }
}

/** La dirección de la imagen guardada de un mensaje, o null si no hay. */
export function chatImageUri(messageId: string): string | null {
  try {
    for (const ext of EXTS) {
      const file = new File(dir(), `${messageId}.${ext}`);
      if (file.exists) return file.uri;
    }
  } catch {
    // ignora
  }
  return null;
}

export function deleteChatImages(messageIds: string[]): void {
  for (const id of messageIds) {
    for (const ext of EXTS) {
      try {
        const file = new File(dir(), `${id}.${ext}`);
        if (file.exists) file.delete();
      } catch {
        // ya no estaba
      }
    }
  }
}
