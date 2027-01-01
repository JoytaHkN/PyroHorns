/**
 * Reemplazo de la capa nativa de `expo-file-system` para el escritorio (Tauri). En el teléfono la da Kotlin; en la versión web que
 * usa el escritorio, la original solo avisa «not supported on web». Metro lo pone en su lugar solo en web (metro.config.js).
 * `File`, `Directory` y `Paths` del paquete siguen siendo los suyos y heredan de estas clases. La API es síncrona, por eso
 * casi todo va por `fsSync` (protocolo `pyrofs`); lo asíncrono va por `fsAsync`.
 */
import { aBase64, desdeBase64, fsAsync, fsSync, nombreDe, normalizar, puenteArchivos, unir, type AvanceDescarga, type InfoArchivo } from './puente';

type Destino = { uri: string };
type Opciones = { overwrite?: boolean; intermediates?: boolean; idempotent?: boolean; append?: boolean; encoding?: string };

const soloApp = (): never => {
  throw new Error('Esto no está disponible en el escritorio.');
};

const unirPartes = (partes: unknown[]): string => partes.map((p) => (typeof p === 'string' ? p : (p as Destino).uri)).join('/').replace(/([^:])\/{2,}/g, '$1/');

abstract class Elemento {
  protected _uri: string;

  constructor(...partes: unknown[]) {
    this._uri = normalizar(unirPartes(partes));
  }

  get uri(): string {
    return this._uri;
  }

  validatePath(): void {}

  protected leerInfo(): InfoArchivo {
    return fsSync<InfoArchivo>('info', { path: this._uri });
  }

  /** Dónde cae un `copy` o `move`: dentro de una carpeta de destino, o en la ruta exacta de un archivo. */
  protected destino(dest: Destino): string {
    return dest instanceof FileSystemDirectory ? unir(dest.uri, nombreDe(this._uri)) : normalizar(dest.uri);
  }

  copySync(dest: Destino, options?: Opciones): void {
    fsSync('copy', { from: this._uri, to: this.destino(dest), overwrite: !!options?.overwrite });
  }

  async copy(dest: Destino, options?: Opciones): Promise<void> {
    await fsAsync('copy', { from: this._uri, to: this.destino(dest), overwrite: !!options?.overwrite });
  }

  moveSync(dest: Destino, options?: Opciones): void {
    const a = this.destino(dest);
    fsSync('move', { from: this._uri, to: a, overwrite: !!options?.overwrite });
    this._uri = a;
  }

  async move(dest: Destino, options?: Opciones): Promise<void> {
    const a = this.destino(dest);
    await fsAsync('move', { from: this._uri, to: a, overwrite: !!options?.overwrite });
    this._uri = a;
  }

  rename(newName: string): void {
    this._uri = fsSync<string>('rename', { path: this._uri, newName });
  }

  delete(): void {
    fsSync('delete', { path: this._uri });
  }
}

class Asa {
  offset: number | null = 0;

  constructor(
    private readonly uri: string,
    modo: string,
  ) {
    if (modo === 'a') this.offset = fsSync<InfoArchivo>('info', { path: uri }).size;
  }

  get size(): number | null {
    return fsSync<InfoArchivo>('info', { path: this.uri }).size;
  }

  close(): void {}

  readBytesSync(length: number): Uint8Array<ArrayBuffer> {
    const bytes = desdeBase64(fsSync<string>('read_at', { path: this.uri, offset: this.offset ?? 0, len: length }));
    this.offset = (this.offset ?? 0) + bytes.length;
    return bytes;
  }

  async readBytes(length: number): Promise<Uint8Array<ArrayBuffer>> {
    const bytes = desdeBase64(await fsAsync<string>('read_at', { path: this.uri, offset: this.offset ?? 0, len: length }));
    this.offset = (this.offset ?? 0) + bytes.length;
    return bytes;
  }

  writeBytesSync(bytes: Uint8Array): void {
    fsSync('write_at', { path: this.uri, offset: this.offset ?? 0, data: aBase64(bytes) });
    this.offset = (this.offset ?? 0) + bytes.length;
  }

  async writeBytes(bytes: Uint8Array): Promise<void> {
    await fsAsync('write_at', { path: this.uri, offset: this.offset ?? 0, data: aBase64(bytes) });
    this.offset = (this.offset ?? 0) + bytes.length;
  }
}

function carga(content: string | Uint8Array | ArrayBuffer, options?: Opciones): { data: string; enc: string; append: boolean } {
  const append = !!options?.append;
  if (typeof content === 'string') return { data: content, enc: options?.encoding === 'base64' ? 'base64' : 'utf8', append };
  return { data: aBase64(content instanceof Uint8Array ? content : new Uint8Array(content)), enc: 'base64', append };
}

export class FileSystemFile extends Elemento {
  get exists(): boolean {
    const i = this.leerInfo();
    return i.exists && !i.isDirectory;
  }

  get size(): number {
    return this.leerInfo().size;
  }

  get md5(): string | null {
    return this.exists ? fsSync<string>('digest', { path: this._uri, algo: 'MD5' }) : null;
  }

  get modificationTime(): number | null {
    return this.leerInfo().mtime;
  }

  get lastModified(): number | null {
    return this.leerInfo().mtime;
  }

  text(): Promise<string> {
    return fsAsync<string>('read_text', { path: this._uri });
  }

  textSync(): string {
    return fsSync<string>('read_text', { path: this._uri });
  }

  async base64(): Promise<string> {
    return fsAsync<string>('read_b64', { path: this._uri });
  }

  base64Sync(): string {
    return fsSync<string>('read_b64', { path: this._uri });
  }

  async bytes(): Promise<Uint8Array<ArrayBuffer>> {
    return desdeBase64(await this.base64());
  }

  bytesSync(): Uint8Array<ArrayBuffer> {
    return desdeBase64(this.base64Sync());
  }

  async write(content: string | Uint8Array | ArrayBuffer, options?: Opciones): Promise<void> {
    await fsAsync('write', { path: this._uri, ...carga(content, options) });
  }

  writeSync(content: string | Uint8Array | ArrayBuffer, options?: Opciones): void {
    fsSync('write', { path: this._uri, ...carga(content, options) });
  }

  create(options?: Opciones): void {
    fsSync('create_file', { path: this._uri, intermediates: !!options?.intermediates, overwrite: !!options?.overwrite });
  }

  info(options?: { md5?: boolean }): { exists: boolean; uri?: string; size?: number; modificationTime?: number; creationTime?: number; md5?: string } {
    const i = this.leerInfo();
    const e = i.exists && !i.isDirectory;
    if (!e) return { exists: false };
    return {
      exists: true,
      uri: this._uri,
      size: i.size,
      ...(i.mtime != null ? { modificationTime: i.mtime } : {}),
      ...(i.ctime != null ? { creationTime: i.ctime } : {}),
      ...(options?.md5 ? { md5: fsSync<string>('digest', { path: this._uri, algo: 'MD5' }) } : {}),
    };
  }

  digest(algorithm: string): Promise<string> {
    return fsAsync<string>('digest', { path: this._uri, algo: algorithm });
  }

  open(mode = 'r'): Asa {
    return new Asa(this._uri, mode);
  }

  canPreview(): Promise<boolean> {
    return Promise.resolve(false);
  }

  preview(): Promise<void> {
    return Promise.reject(new Error('La vista previa no está disponible en el escritorio.'));
  }

  upload(): Promise<never> {
    return Promise.reject(new Error('Subir archivos con File.upload no está disponible en el escritorio.'));
  }

  createUploadTask(): never {
    return soloApp();
  }
}

export class FileSystemDirectory extends Elemento {
  get exists(): boolean {
    const i = this.leerInfo();
    return i.exists && i.isDirectory;
  }

  get size(): number | null {
    return this.exists ? fsSync<number>('dir_size', { path: this._uri }) : null;
  }

  create(options?: Opciones): void {
    fsSync('mkdir', { path: this._uri, intermediates: !!options?.intermediates, idempotent: !!options?.idempotent, overwrite: !!options?.overwrite });
  }

  createFile(name: string, _mimeType: string | null): Destino {
    const uri = unir(this._uri, name);
    fsSync('create_file', { path: uri, intermediates: false, overwrite: false });
    return { uri };
  }

  createDirectory(name: string): Destino {
    const uri = unir(this._uri, name);
    fsSync('mkdir', { path: uri, intermediates: false, idempotent: false, overwrite: false });
    return { uri };
  }

  listAsRecords(): { isDirectory: boolean; uri: string }[] {
    return fsSync<{ isDirectory: boolean; uri: string }[]>('list', { path: this._uri });
  }

  info(): { exists: boolean; uri?: string; size?: number; modificationTime?: number; creationTime?: number; files?: string[] } {
    const i = this.leerInfo();
    if (!i.exists || !i.isDirectory) return { exists: false };
    return {
      exists: true,
      uri: this._uri,
      size: fsSync<number>('dir_size', { path: this._uri }),
      ...(i.mtime != null ? { modificationTime: i.mtime } : {}),
      ...(i.ctime != null ? { creationTime: i.ctime } : {}),
      files: this.listAsRecords().map((r) => nombreDe(r.uri)),
    };
  }
}

class TareaNoDisponible {
  start(): Promise<never> {
    return Promise.reject(new Error('No disponible en el escritorio.'));
  }
}

class Vigilante {
  remove(): void {}
}

// ---- Descargas con avance ----
type Oyente = (e: { uuid: string; data: { bytesWritten: number; totalBytes: number } }) => void;
const oyentes = new Set<Oyente>();
let suscrito = false;
function suscribir(): void {
  if (suscrito) return;
  const p = puenteArchivos();
  if (!p) return;
  suscrito = true;
  p.onDownload((e: AvanceDescarga) => {
    for (const cb of oyentes) cb({ uuid: e.uuid, data: { bytesWritten: e.done, totalBytes: e.total } });
  });
}

const rutas = () => puenteArchivos()?.paths ?? { document: '', cache: '', bundle: '' };

const modulo = {
  FileSystemFile,
  FileSystemDirectory,
  FileSystemUploadTask: TareaNoDisponible,
  FileSystemDownloadTask: TareaNoDisponible,
  FileSystemWatcher: Vigilante,
  get documentDirectory(): string {
    return rutas().document;
  },
  get cacheDirectory(): string {
    return rutas().cache;
  },
  get bundleDirectory(): string {
    return rutas().bundle;
  },
  totalDiskSpace: 0,
  availableDiskSpace: 0,
  info(uri: string): { exists: boolean; isDirectory: boolean | null } {
    const i = fsSync<InfoArchivo>('info', { path: uri });
    return { exists: i.exists, isDirectory: i.exists ? i.isDirectory : null };
  },
  async downloadFileAsync(url: string, destination: Destino, options?: Opciones, uuid?: string): Promise<string> {
    const p = puenteArchivos();
    if (!p) throw new Error('Las descargas solo están disponibles en la app.');
    return p.fsDownload(url, normalizar(destination.uri), uuid ?? `descarga-${Date.now()}`, !!options?.idempotent);
  },
  cancelDownloadAsync(uuid: string): void {
    void puenteArchivos()?.fsCancel(uuid);
  },
  async pickDirectoryAsync(initialUri?: string): Promise<Destino> {
    const elegida = await puenteArchivos()?.pickFolder(initialUri);
    if (!elegida) throw new Error('No se eligió ninguna carpeta.');
    return { uri: elegida };
  },
  async pickFileAsync(options?: { multipleFiles?: boolean }): Promise<Destino | Destino[]> {
    const elegidos = (await puenteArchivos()?.pickFile(!!options?.multipleFiles)) ?? [];
    if (elegidos.length === 0) throw new Error('No se eligió ningún archivo.');
    return options?.multipleFiles ? elegidos.map((uri) => ({ uri })) : { uri: elegidos[0] ?? '' };
  },
  canPreview: (): Promise<boolean> => Promise.resolve(false),
  preview: (): Promise<void> => Promise.resolve(),
  addListener(evento: string, cb: Oyente): { remove: () => void } {
    if (evento !== 'downloadProgress') return { remove: () => {} };
    suscribir();
    oyentes.add(cb);
    return { remove: () => void oyentes.delete(cb) };
  },
};

export default modulo;
