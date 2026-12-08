/** Las herramientas de archivos sobre las carpetas que el usuario añadió (SAF, S3). */
import { Directory, File } from 'expo-file-system';
import { useSettings } from '@/store/settings';
import type { ToolHost } from './engine';
import { listFolder, readText } from './files/fs';
import { resolvePath } from './tools';

const find = (path: string) => resolvePath(path, useSettings.getState().fileRoots, listFolder);

/** Escribe y comprueba: algunos proveedores no recortan el archivo anterior al sobrescribir. */
async function put(folder: string, name: string, content: string, existing?: string): Promise<string> {
  let file = existing ? new File(existing) : new Directory(folder).createFile(name, null);
  await file.write(content);
  if ((await new File(file.uri).text()) !== content) {
    new File(file.uri).delete();
    file = new Directory(folder).createFile(name, null);
    await file.write(content);
  }
  return file.uri;
}

export const phoneToolHost: ToolHost = {
  async list(path) {
    const at = find(path);
    const uri = !at.name ? at.folder : at.entry?.isDir ? at.entry.uri : null;
    if (!uri) throw new Error(`No existe la carpeta «${path}».`);
    const names = listFolder(uri).slice(0, 80).map((e) => (e.isDir ? `${e.name}/` : e.name));
    return names.length ? names.join('\n') : 'La carpeta está vacía.';
  },
  async read(path) {
    const at = find(path);
    if (!at.entry || at.entry.isDir) throw new Error(`No existe el archivo «${path}».`);
    return readText(at.entry.uri);
  },
  async write(path, content) {
    const at = find(path);
    if (!at.name || at.entry?.isDir) throw new Error('Falta el nombre del archivo.');
    // Sin la versión anterior no habría «Deshacer»: si no se puede leer, no se sobrescribe.
    const before = at.entry ? await readText(at.entry.uri) : null;
    const uri = await put(at.folder, at.name, content, at.entry?.uri);
    return { done: `${before === null ? 'Creado' : 'Cambiado'}: ${path}`, undo: JSON.stringify({ folder: at.folder, name: at.name, uri, before }) };
  },
  async undo(undo) {
    const u = JSON.parse(undo) as { folder: string; name: string; uri: string; before: string | null };
    if (u.before === null) new File(u.uri).delete();
    else await put(u.folder, u.name, u.before, u.uri);
  },
};
