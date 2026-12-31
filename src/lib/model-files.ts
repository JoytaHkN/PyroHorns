import { LOCAL_MODELS, type LocalModel } from '@/data/models';

/**
 * Cómo lee la app los GGUF (S3, P14-C):
 * - `app`: solo la carpeta de modelos de la app; se llena con el selector de archivos. No pide permisos (por defecto).
 * - `all`: además abre los GGUF directo desde la carpeta del proyecto en /sdcard. Pide «Acceso a todos los archivos».
 */
export type ModelAccess = 'app' | 'all';

export const DEFAULT_MODEL_ACCESS: ModelAccess = 'app';

/** Carpeta compartida con los GGUF cuando el acceso es «Todo el almacenamiento». */
export const SHARED_MODELS_DIR = '/sdcard/IA/Proyectos/APK IA';

/** Quita el esquema `file://` y la barra final: el motor nativo y `Paths.info` esperan rutas distintas. */
export function plainPath(uriOrPath: string): string {
  return uriOrPath.replace(/^file:\/\//, '').replace(/\/+$/, '');
}

/**
 * P063: la dirección `file://` de una ruta para `File` y `Directory`. expo-file-system pasa la dirección por el analizador de URL
 * (codifica espacios, pero deja `[ ] ^ | \` y un `%` suelto, y toma `#` y `?` como fragmento y consulta) y Android la abre con
 * `URI.create`, que rechaza esos caracteres: un video «Título [id].mp4» de yt-dlp fallaba con «Illegal character in path». Recibe
 * una ruta normal (sin codificar) y codifica esos caracteres antes.
 */
export function fileUri(path: string): string {
  return `file://${path.replace(/[%[\]^|\\{}`"<>#?]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)}`;
}

/**
 * Carpetas donde buscar un modelo, por orden: la que elegiste, la del proyecto (y su subcarpeta GGUF) y la de la app, que
 * siempre cuenta (ahí caen las importaciones).
 */
export function modelSearchFolders(access: ModelAccess, appModelsDir: string, chosen?: string | null): string[] {
  const own = plainPath(appModelsDir);
  if (access !== 'all') return [own];
  return [...new Set([...(chosen ? [plainPath(chosen)] : []), `${SHARED_MODELS_DIR}/GGUF`, SHARED_MODELS_DIR, own])];
}

/** La carpeta que devuelve el selector de Android, como ruta normal; null si no es del almacenamiento del teléfono. */
export function treeUriToPath(uri: string): string | null {
  if (uri.startsWith('file://') || uri.startsWith('/')) return decodeURI(plainPath(uri));
  const m = /^content:\/\/([^/]+)\/tree\/([^/]+)/.exec(uri);
  if (!m) return null;
  const [volume, ...rest] = decodeURIComponent(m[2]!).split(':');
  const path = rest.join(':').replace(/\/+$/, '');
  const root =
    m[1] === 'com.android.providers.downloads.documents' && volume === 'downloads'
      ? '/storage/emulated/0/Download'
      : m[1] !== 'com.android.externalstorage.documents'
        ? null
        : volume === 'primary'
          ? '/storage/emulated/0'
          : volume === 'home'
            ? '/storage/emulated/0/Documents'
            : /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(volume!)
              ? `/storage/${volume}`
              : null;
  return root === null ? null : path ? `${root}/${path}` : root;
}

/** Primera carpeta que contiene el archivo, o null. `exists` es la comprobación real (inyectada para poder probarla). */
export function findModelPath(file: string, folders: string[], exists: (path: string) => boolean): string | null {
  for (const folder of folders) {
    const path = `${plainPath(folder)}/${file}`;
    let found = false;
    try {
      found = exists(path);
    } catch {
      found = false;
    }
    if (found) return path;
  }
  return null;
}

/** Modelo conocido cuyo archivo se llama así (sin distinguir mayúsculas), o undefined. */
export function knownModelForFile(name: string, models: LocalModel[] = LOCAL_MODELS): LocalModel | undefined {
  const wanted = name.trim().toLowerCase();
  return models.find((m) => m.file.toLowerCase() === wanted);
}

/** Modelo conocido con ese tamaño exacto en bytes (los 4 GGUF del plan tienen tamaños distintos). */
export function knownModelForSize(bytes: number, models: LocalModel[] = LOCAL_MODELS): LocalModel | undefined {
  return bytes > 0 ? models.find((m) => m.bytes === bytes) : undefined;
}

/**
 * Identifica el archivo que eligió el usuario: primero por nombre y, si el selector no da un nombre
 * reconocible (algunos proveedores devuelven un número), por tamaño exacto.
 */
export function matchPickedModel(name: string, bytes: number, models: LocalModel[] = LOCAL_MODELS): LocalModel | undefined {
  return knownModelForFile(name, models) ?? knownModelForSize(bytes, models);
}

/** Mensaje claro cuando no se encuentra un modelo, según la vía elegida y el permiso. */
export function missingModelMessage(file: string, access: ModelAccess, allFilesGranted: boolean): string {
  if (access === 'all' && !allFilesGranted) {
    return `No se puede leer ${file}: falta el permiso «Acceso a todos los archivos». Concédelo en Modelos → Acceso a los modelos.`;
  }
  if (access === 'all') {
    return `No se encontró ${file} en tu carpeta de modelos, en ${SHARED_MODELS_DIR} (ni en su carpeta GGUF) ni en la de la app. Elige la carpeta en Modelos.`;
  }
  return `No se encontró ${file} en la carpeta de modelos de la app. Impórtalo desde Modelos → Importar archivo .gguf, o elige «Todo el almacenamiento».`;
}
