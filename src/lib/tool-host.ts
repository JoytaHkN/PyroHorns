/** Las herramientas de archivos sobre las carpetas que el usuario añadió (SAF, S3). */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { useSettings } from '@/store/settings';
import type { ToolHost } from './engine';
import { listFolder, readText } from './files/fs';
import { resolvePath } from './tools';

/** Con Linux instalado, su carpeta de trabajo va primero: lo que el agente escribe es lo que luego puede ejecutar. */
const roots = () => {
  const linux = linuxState();
  const own = linux.installed ? [{ uri: `file://${linux.workspace}`, name: 'workspace' }] : [];
  return [...own, ...useSettings.getState().fileRoots];
};
const find = (path: string) => resolvePath(path.replace(/^\/workspace\/?/, ''), roots(), listFolder);

/** Segundos como mucho para un comando (instalar paquetes tarda). */
const RUN_SECONDS = 120;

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
  linux: () => linuxState().installed,
  async run(command, shareStorage) {
    const share = shareStorage && useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
    const [code = '', ...lines] = (await linuxRun(command, share, RUN_SECONDS)).split('\n');
    const output = lines.join('\n').trim().slice(-2800);
    const status = code === '0' ? 'Terminó bien' : code === '124' || code === '143' ? `Cortado a los ${RUN_SECONDS} s` : `Falló (código ${code})`;
    return `${status}\n${output || '(sin salida)'}`;
  },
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
