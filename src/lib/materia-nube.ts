/**
 * Materia desde una carpeta de Google Drive (pedido del 2026-12-14): la app mira la carpeta en solo lectura, trae lo nuevo o cambiado a una
 * copia local, lo agrega a la asignatura y genera material extra aparte (resúmenes, cuestionarios…). Nunca escribe en el Drive ni toca
 * los originales. Puro: enlaces, comparación con la vez anterior, órdenes de rclone y a qué asignatura va cada archivo.
 */
import { materialKind } from './materia';

/** El identificador de la carpeta: de `…/folders/ID`, `…/folders/ID?usp=sharing` o `…?id=ID`. null si no parece un enlace de carpeta de Drive. */
export function folderIdFrom(link: string): string | null {
  const t = link.trim();
  if (/^[\w-]{20,}$/.test(t)) return t;
  if (!/^https:\/\/drive\.google\.com\//i.test(t)) return null;
  return /\/folders\/([\w-]{20,})/.exec(t)?.[1] ?? /[?&]id=([\w-]{20,})/.exec(t)?.[1] ?? null;
}

export interface Remote {
  /** Ruta dentro de la carpeta, con `/`. */
  path: string;
  id: string;
  mod: string;
  size: number;
}

/** La lista que escribe `rclone lsjson -R`. */
export function parseManifest(json: string): Remote[] {
  const rows = JSON.parse(json) as { Path?: string; ID?: string; ModTime?: string; Size?: number; IsDir?: boolean }[];
  return rows
    .filter((r) => !r.IsDir && typeof r.Path === 'string' && r.Path)
    .map((r) => ({ path: r.Path!, id: r.ID ?? '', mod: r.ModTime ?? '', size: typeof r.Size === 'number' ? r.Size : -1 }));
}

/** Lo que cambia cuando el archivo cambia (los documentos de Google no traen tamaño: manda la fecha). */
export const signature = (r: Remote): string => `${r.id}|${r.mod}|${r.size}`;

export interface Plan {
  /** Nuevos o modificados desde la última vez, y que la app sabe leer. */
  fetch: Remote[];
  /** Los que no se pueden leer (para decirlo, no para bajarlos). */
  skipped: Remote[];
  /** Los que ya estaban igual. */
  same: number;
}

/** Compara con lo visto la última vez (`seen`: ruta → firma). Solo se baja lo que la app puede leer y no pasa del tope de tamaño. */
export function plan(now: Remote[], seen: Record<string, string>, maxBytes = 200e6): Plan {
  const out: Plan = { fetch: [], skipped: [], same: 0 };
  for (const r of now) {
    if (seen[r.path] === signature(r)) out.same++;
    else if (materialKind(r.path) === 'otro' || r.size > maxBytes) out.skipped.push(r);
    else out.fetch.push(r);
  }
  return out;
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const head = 'exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive';
/** Los Google Docs, Hojas y Presentaciones se traen como Word, Excel y PowerPoint. */
const EXPORT = '--drive-export-formats docx,xlsx,pptx';

export const manifestFile = (key: string) => `.nubes/materia-${key}.json`;
export const listFile = (key: string) => `.nubes/materia-${key}-lista.txt`;
export const localDir = (key: string) => `nubes/materia/${key}`;

/** Escribe la lista de todo lo que hay en la carpeta (solo lee). */
export const manifestScript = (folderId: string, key: string) =>
  `${head} && command -v rclone >/dev/null && mkdir -p /workspace/.nubes && rclone lsjson -R --files-only ${EXPORT} --drive-root-folder-id ${quote(folderId)} drive: > /workspace/${manifestFile(key)}`;

/** Trae solo lo de la lista (una ruta por línea) a la copia local. `copy` nunca borra nada, ni allí ni aquí. */
export const fetchScript = (folderId: string, key: string) =>
  `${head} && mkdir -p ${quote(`/workspace/${localDir(key)}`)} && rclone copy ${EXPORT} --drive-root-folder-id ${quote(folderId)} --files-from /workspace/${listFile(key)} drive: ${quote(`/workspace/${localDir(key)}`)} --stats-one-line --stats 5s -v`;

/** El texto de la lista de archivos a traer. */
export const fileList = (items: Remote[]): string => items.map((r) => r.path).join('\n');

export type Mode = 'una' | 'subcarpetas';

const norm = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** La asignatura (o biblioteca) de un archivo: en «una», la elegida; en «subcarpetas», la de su primera carpeta (parecida a una asignatura conocida, o con su nombre). */
export function libraryFor(path: string, mode: Mode, fallback: string, known: string[]): string {
  if (mode === 'una') return fallback;
  const parts = path.split('/');
  if (parts.length < 2) return fallback;
  const folder = parts[0]!;
  const n = norm(folder);
  if (!n) return fallback;
  const exact = known.find((k) => norm(k) === n);
  if (exact) return exact;
  // «Redes 1 - 2025» ≈ «Redes 1»: la conocida más larga cuyo nombre está dentro del de la carpeta, o al revés.
  const near = known.filter((k) => norm(k).length >= 4 && (n.includes(norm(k)) || norm(k).includes(n))).sort((a, b) => b.length - a.length)[0];
  return near ?? folder;
}

/** Nombre corto y seguro para guardar la copia local de cada enlace. */
export const keyOf = (folderId: string): string => folderId.replace(/[^\w]/g, '').slice(0, 12).toLowerCase();

/** `source` con que se guarda en la biblioteca: así un archivo que cambió reemplaza al anterior en vez de repetirse. */
export const sourceOf = (key: string, path: string): string => `drive:${key}:${path}`;

/** Una clave por (archivo, versión, tipo de material): lo ya generado no se vuelve a generar. */
export const madeKey = (library: string, path: string, sig: string, kind: string): string => `${library}|${path}|${sig}|${kind}`;

/** Gratuito: sin llave (Pollinations) o con el «free» en el nombre del modelo (OpenRouter «:free», OpenCode «-free»). Lo demás depende de tu plan. */
export function isFree(m: { cloud?: { apiModel: string } }, keyless: boolean): boolean {
  if (!m.cloud) return true;
  return keyless || /(:|-)free$/i.test(m.cloud.apiModel);
}
