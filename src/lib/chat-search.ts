/** Buscar texto dentro de un chat: sin distinguir mayúsculas ni tildes. Puro. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Posiciones (desde 0) de los mensajes que contienen lo buscado, en orden. Con menos de 2 letras no busca. */
export function findMatches(texts: string[], query: string): number[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  return texts.flatMap((t, i) => (fold(t).includes(q) ? [i] : []));
}

/** Siguiente o anterior coincidencia, dando la vuelta al llegar al final. */
export const stepMatch = (current: number, count: number, direction: 1 | -1): number => (count ? (current + direction + count) % count : 0);
