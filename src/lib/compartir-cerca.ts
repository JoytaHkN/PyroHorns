/** Lógica pura de «Compartir cerca»: nombres, tamaños y orden de los dispositivos encontrados. */
export interface Peer {
  alias: string;
  ip: string;
  port: number;
  protocol: string;
  model: string;
  kind: string;
}

/** Añade o actualiza un dispositivo (la clave es su dirección) y los deja ordenados por nombre. */
export function upsertPeer(list: Peer[], peer: Peer): Peer[] {
  const rest = list.filter((p) => p.ip !== peer.ip);
  return [...rest, peer].sort((a, b) => a.alias.localeCompare(b.alias));
}

export function sizeText(bytes: number): string {
  if (!(bytes > 0)) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** i;
  return `${value >= 100 || i === 0 ? Math.round(value) : value.toFixed(1).replace('.', ',')} ${units[i]}`;
}

/** Texto del aviso «¿Aceptas recibir…?». */
export function requestText(alias: string, files: { name: string; size: number }[]): string {
  const shown = files.slice(0, 6).map((f) => `• ${f.name} (${sizeText(f.size)})`);
  const more = files.length > shown.length ? [`… y ${files.length - shown.length} más`] : [];
  const total = files.reduce((n, f) => n + (f.size > 0 ? f.size : 0), 0);
  return [`${alias} quiere enviarte ${files.length === 1 ? 'un archivo' : `${files.length} archivos`} (${sizeText(total)}):`, ...shown, ...more].join('\n');
}

/** Fracción 0–1 de lo recibido o enviado; null si no se sabe el tamaño. */
export const fractionOf = (done: number, size: number): number | null => (size > 0 ? Math.max(0, Math.min(1, done / size)) : null);
