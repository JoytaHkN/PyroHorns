/**
 * Puente de archivos del escritorio (Tauri): lo que `desktop-tauri/src/puente.js` deja en `window.pyrohornsDesktop`.
 * En el teléfono y en el navegador no existe. La implementación en Rust es `desktop-tauri/src/archivos.rs`.
 */
export interface InfoArchivo {
  exists: boolean;
  isDirectory: boolean;
  size: number;
  mtime: number | null;
  ctime: number | null;
}

export interface AvanceDescarga {
  uuid: string;
  path: string;
  done: number;
  total: number;
}

export interface PuenteArchivos {
  paths: { document: string; cache: string; bundle: string };
  fsSync<T = unknown>(op: string, args: Record<string, unknown>): T;
  fsAsync<T = unknown>(op: string, args: Record<string, unknown>): Promise<T>;
  fsDownload(url: string, dest: string, uuid: string, idempotent: boolean): Promise<string>;
  fsCancel(uuid: string): Promise<void>;
  pickFolder(initial?: string): Promise<string | null>;
  pickFile(multiple: boolean): Promise<string[]>;
  openPath(path: string): Promise<void>;
  revealPath(path: string): Promise<void>;
  onDownload(cb: (e: AvanceDescarga) => void): () => void;
  /** Eventos del núcleo por nombre (procesos); devuelve la función que deja de escuchar. */
  onEvent?(name: string, cb: (e: any) => void): () => void;
}

export const puenteArchivos = (): PuenteArchivos | null => {
  const b = (globalThis as { pyrohornsDesktop?: Partial<PuenteArchivos> }).pyrohornsDesktop;
  return b?.fsSync && b.fsAsync && b.paths ? (b as PuenteArchivos) : null;
};

const puente = (): PuenteArchivos => {
  const p = puenteArchivos();
  if (!p) throw new Error('Los archivos solo están disponibles en la app.');
  return p;
};

export const fsSync = <T = unknown>(op: string, args: Record<string, unknown>): T => puente().fsSync<T>(op, args);
export const fsAsync = <T = unknown>(op: string, args: Record<string, unknown>): Promise<T> => puente().fsAsync<T>(op, args);

/** Direcciones `file:///…` (o una ruta simple) a la forma que entiende `archivos.rs`. */
export function normalizar(crudo: string): string {
  const s = crudo.replace(/\\/g, '/');
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return s.length > 8 && s.endsWith('/') ? s.replace(/\/+$/, '') : s;
  if (/^[a-zA-Z]:\//.test(s)) return `file:///${s}`;
  const sinBarra = s.length > 1 ? s.replace(/\/+$/, '') : s;
  return sinBarra.startsWith('/') ? `file://${sinBarra}` : `file:///${sinBarra}`;
}

export const nombreDe = (uri: string): string => uri.replace(/\/+$/, '').split('/').pop() ?? '';

export const unir = (base: string, nombre: string): string => `${base.replace(/\/+$/, '')}/${nombre}`;

export function aBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function desdeBase64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}
