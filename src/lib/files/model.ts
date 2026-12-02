/** Explorador de archivos (P29-F1): lógica sin el móvil. S9: ningún nombre de archivo llega a los registros. */

export interface FileEntry {
  name: string;
  isDir: boolean;
  uri: string;
  size?: number;
  modified?: number;
  mime?: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Carpetas primero; luego por nombre, sin tildes ni mayúsculas. */
export const sortEntries = (list: FileEntry[]): FileEntry[] =>
  [...list].sort((a, b) => Number(b.isDir) - Number(a.isDir) || fold(a.name).localeCompare(fold(b.name), 'es', { numeric: true }));

export function formatSize(bytes: number | undefined): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(1).replace('.', ',')} ${units[i]}`;
}

const TEXT = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'log', 'ini', 'yml', 'yaml', 'toml', 'py', 'js', 'ts', 'tsx', 'kt', 'java', 'c', 'cpp', 'h', 'sh', 'css', 'sql', 'srt', 'conf']);
const IMAGE = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp']);

/** Qué se puede enseñar de un archivo: su texto, la imagen, o nada (solo copiarlo o moverlo). */
export function fileKind(name: string, mime?: string): 'text' | 'image' | 'other' {
  if (mime?.startsWith('text/')) return 'text';
  if (mime?.startsWith('image/') && mime !== 'image/svg+xml') return 'image';
  const ext = name.includes('.') ? fold(name.slice(name.lastIndexOf('.') + 1)) : '';
  if (TEXT.has(ext)) return 'text';
  if (IMAGE.has(ext)) return 'image';
  return 'other';
}

/** «foto.jpg» → «foto (2).jpg» si ya existe, sin distinguir mayúsculas. */
export function uniqueName(name: string, taken: string[]): string {
  const used = new Set(taken.map(fold));
  if (!used.has(fold(name))) return name;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})${ext}`;
    if (!used.has(fold(candidate))) return candidate;
  }
}

/**
 * ¿Quedó completa la copia? Se compara con los bytes que de verdad se leyeron, no con el tamaño que dice el origen (en las
 * carpetas del sistema puede venir vacío). Si el destino no informa su tamaño, no se puede saber y se da por buena.
 */
export const copyIsComplete = (readBytes: number, writtenSize: number | null | undefined): boolean =>
  writtenSize === null || writtenSize === undefined || writtenSize === readBytes;

/** El aviso de confirmación (S19): nada se copia ni se mueve sin que el usuario lo acepte. */
export function copyMessage(kind: 'copy' | 'move', name: string, destination: string, exists: boolean): string {
  const verb = kind === 'copy' ? 'Copiar' : 'Mover';
  const extra = exists ? ' Ya existe uno con ese nombre: la copia se llamará «… (2)» y no se pisará nada.' : '';
  const tail = kind === 'move' ? ' El original desaparece de su carpeta.' : '';
  return `${verb} «${name}» a «${destination}».${extra}${tail}`;
}
