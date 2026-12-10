/** Material de una asignatura: qué se puede hacer con cada archivo y por qué algunos no se pueden leer. Puro. */
import { kindOf } from './documents';

export type MaterialKind = 'documento' | 'audio' | 'imagen' | 'zip' | 'otro';

const ext = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
/** Los videos van con los audios: se transcribe lo que se oye. */
const SOUND = ['mp3', 'm4a', 'wav', 'ogg', 'opus', 'aac', 'flac', 'amr', 'mp4', 'm4v', 'mkv', 'webm', 'mov', '3gp', 'avi'];
const IMAGE = ['jpg', 'jpeg', 'png', 'webp', 'bmp'];

export function materialKind(name: string): MaterialKind {
  if (kindOf(name)) return 'documento';
  const e = ext(name);
  if (SOUND.includes(e)) return 'audio';
  if (IMAGE.includes(e)) return 'imagen';
  return e === 'zip' ? 'zip' : 'otro';
}

export function whyUnreadable(name: string): string {
  const e = ext(name);
  if (['pkt', 'pka', 'pkz'].includes(e)) return 'Packet Tracer guarda este formato cifrado. Ábrelo en Packet Tracer y sube un texto con la configuración (show running-config) o capturas.';
  if (['doc', 'ppt', 'xls'].includes(e)) return 'Formato antiguo de Office: guárdalo como .docx o .pptx, o expórtalo a PDF.';
  if (['xlsx', 'ods', 'odt', 'odp'].includes(e)) return 'Todavía no lo leo: expórtalo a PDF.';
  if (['rar', '7z'].includes(e)) return 'Solo abro .zip.';
  return 'No es un formato con texto, audio o imagen que pueda leer.';
}

/** Nombre de carpeta seguro para guardar lo transcrito o reconocido. */
export const folderName = (library: string) => library.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'materia';

/** Un trozo corto para mostrar bajo un tema, sin cortar palabras. */
export function excerpt(text: string, max = 220): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : max)}…`;
}
