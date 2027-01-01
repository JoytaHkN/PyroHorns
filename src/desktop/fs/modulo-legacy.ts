/** Reemplazo de `ExponentFileSystem` (la capa `expo-file-system/legacy`) para el escritorio; solo lo que la app usa. */
import { fsAsync, nombreDe, normalizar, puenteArchivos, type InfoArchivo } from './puente';

type Op = { encoding?: string; intermediates?: boolean; idempotent?: boolean };

const rutas = () => puenteArchivos()?.paths ?? { document: '', cache: '', bundle: '' };
const base64 = (o?: Op) => o?.encoding === 'base64';

export default {
  get documentDirectory(): string {
    return rutas().document;
  },
  get cacheDirectory(): string {
    return rutas().cache;
  },
  get bundleDirectory(): string {
    return rutas().bundle;
  },
  async getInfoAsync(uri: string, options?: { md5?: boolean }): Promise<Record<string, unknown>> {
    const i = await fsAsync<InfoArchivo>('info', { path: uri });
    if (!i.exists) return { exists: false, isDirectory: false, uri };
    return {
      exists: true,
      isDirectory: i.isDirectory,
      uri: normalizar(uri),
      size: i.size,
      modificationTime: (i.mtime ?? 0) / 1000,
      ...(options?.md5 && !i.isDirectory ? { md5: await fsAsync<string>('digest', { path: uri, algo: 'MD5' }) } : {}),
    };
  },
  readAsStringAsync(uri: string, options?: Op): Promise<string> {
    return fsAsync<string>(base64(options) ? 'read_b64' : 'read_text', { path: uri });
  },
  async writeAsStringAsync(uri: string, contents: string, options?: Op): Promise<void> {
    await fsAsync('write', { path: uri, data: contents, enc: base64(options) ? 'base64' : 'utf8' });
  },
  async deleteAsync(uri: string, options?: Op): Promise<void> {
    const i = await fsAsync<InfoArchivo>('info', { path: uri });
    if (!i.exists && !options?.idempotent) throw new Error(`No existe: ${nombreDe(uri)}`);
    await fsAsync('delete', { path: uri });
  },
  async moveAsync(o: { from: string; to: string }): Promise<void> {
    await fsAsync('move', { from: o.from, to: o.to, overwrite: false });
  },
  async copyAsync(o: { from: string; to: string }): Promise<void> {
    await fsAsync('copy', { from: o.from, to: o.to, overwrite: false });
  },
  async makeDirectoryAsync(uri: string, options?: Op): Promise<void> {
    await fsAsync('mkdir', { path: uri, intermediates: !!options?.intermediates, idempotent: true, overwrite: false });
  },
  async readDirectoryAsync(uri: string): Promise<string[]> {
    return (await fsAsync<{ uri: string }[]>('list', { path: uri })).map((r) => nombreDe(r.uri));
  },
};
