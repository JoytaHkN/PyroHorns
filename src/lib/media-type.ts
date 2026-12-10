/** El tipo de un archivo para el televisor, por su extensión; null si no se puede transmitir. Puro. */
const TYPES: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
};
export const mediaType = (name: string): string | null => TYPES[name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''] ?? null;
