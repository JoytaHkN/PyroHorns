/**
 * Archivos del teléfono con el selector de carpetas del sistema (SAF, P29-F1, decisión 2a): la app solo ve las carpetas que el
 * usuario elige y no pide «todo el almacenamiento». Copiar y mover se hacen leyendo y escribiendo, y mover borra el original solo
 * si la copia quedó del mismo tamaño. Sirve igual con rutas normales (`file://`), que es como lo comprueba la Autoprueba.
 */
import { Directory, File } from 'expo-file-system';
import { copyIsComplete, sortEntries, uniqueName, type FileEntry } from './model';

/** Más que esto no se lee entero en memoria. */
export const MAX_COPY_BYTES = 100 * 1024 * 1024;
export const MAX_TEXT_BYTES = 200 * 1024;

export async function pickFolder(): Promise<{ uri: string; name: string }> {
  const dir = await Directory.pickDirectoryAsync();
  return { uri: dir.uri, name: dir.name };
}

export function listFolder(uri: string): FileEntry[] {
  return sortEntries(
    new Directory(uri).list().map((item): FileEntry => {
      if (item instanceof Directory) return { name: item.name, isDir: true, uri: item.uri };
      return {
        name: item.name,
        isDir: false,
        uri: item.uri,
        ...(item.size != null ? { size: item.size } : {}),
        ...(item.type ? { mime: item.type } : {}),
        ...(item.modificationTime != null ? { modified: item.modificationTime } : {}),
      };
    }),
  );
}

/** El texto de un archivo, si no es demasiado grande. */
export async function readText(uri: string): Promise<string> {
  const file = new File(uri);
  if ((file.size ?? 0) > MAX_TEXT_BYTES) throw new Error('Es demasiado grande para leerlo aquí.');
  return file.text();
}

/** ¿Ya hay en esa carpeta uno con ese nombre? */
export const existsIn = (destinationUri: string, name: string): boolean =>
  new Directory(destinationUri).list().some((item) => item.name.toLowerCase() === name.toLowerCase());

/**
 * Copia (o mueve) un archivo a una carpeta sin pisar nada: si el nombre existe, entra como «nombre (2)».
 * Devuelve el nombre con que quedó.
 */
export async function transfer(kind: 'copy' | 'move', sourceUri: string, destinationUri: string): Promise<string> {
  const source = new File(sourceUri);
  const destination = new Directory(destinationUri);
  if ((source.size ?? 0) > MAX_COPY_BYTES) throw new Error('Es demasiado grande para copiarlo desde aquí.');
  const bytes = await source.bytes();
  const name = uniqueName(source.name, destination.list().map((item) => item.name));
  const target = destination.createFile(name, source.type ?? null);
  try {
    await target.write(bytes);
    // Se vuelve a abrir el destino: el objeto de recién creado puede traer un tamaño viejo.
    const written = new File(target.uri).size;
    if (!copyIsComplete(bytes.length, written)) throw new Error(`La copia no quedó completa (leídos ${bytes.length} B, destino ${written ?? '?'} B).`);
  } catch (e) {
    // Una copia a medias no se deja.
    try {
      target.delete();
    } catch {
      // ya no estaba
    }
    throw e;
  }
  if (kind === 'move') source.delete();
  return name;
}
