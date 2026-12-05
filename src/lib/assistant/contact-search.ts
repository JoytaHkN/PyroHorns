/**
 * Busca en toda la agenda por una parte del nombre, sin tildes y por sonido (P37-6). Solo ordena candidatos: decidir si se
 * actúa o se pregunta es de `pickContact`. Los nombres no salen del teléfono ni se anotan en el diagnóstico (S9).
 */
export interface ContactEntry {
  id: string;
  name: string;
  starred: boolean;
  phone: boolean;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** «1ro», «1er» o «1º» se guardan en la agenda; al hablar se dice «primero». */
export const spellOrdinals = (s: string) =>
  s.replace(/(?<![\p{L}\p{N}])(?:1\.?\s?(?:ro|ero|er|º|°)|2\.?\s?(?:do|º|°)|3\.?\s?(?:ro|ero|er|º|°))(?![\p{L}\p{N}])/giu, (m) =>
    m[0] === '1' ? 'primero' : m[0] === '2' ? 'segundo' : 'tercero',
  );

const words = (s: string) => spellOrdinals(fold(s)).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Letras que suenan igual en español (b/v, s/z/c, ll/y, qu/k, h muda, gn/ñ) y letras dobles. */
const sound = (w: string) =>
  w
    // P97: «gn» y «ny» suenan como «ñ» («Mugno» → Muñoz).
    .replace(/gn|ny/g, 'n') // la ñ ya llega como n (sin tildes)
    .replace(/h/g, '')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/qu/g, 'k')
    .replace(/c(?=[ei])/g, 's')
    .replace(/z/g, 's')
    .replace(/c/g, 'k')
    .replace(/(.)\1+/g, '$1');

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/** Cuanto menor, mejor; Infinity si no se parece. */
function wordScore(said: string, own: string): number {
  if (said === own) return 0;
  if (said.length >= 2 && own.startsWith(said)) return 1;
  const a = sound(said);
  const b = sound(own);
  if (a === b) return 1.5;
  // Con menos de tres sonidos casaría cualquier cosa («zzz» suena como «s»).
  if (a.length >= 3 && b.startsWith(a)) return 2;
  const allowed = said.length >= 6 ? 2 : said.length >= 4 ? 1 : 0;
  const d = allowed ? distance(a, b) : Infinity;
  return d <= allowed ? 3 + d : Infinity;
}

/** ¿Hay un contacto que case de verdad (igual, comienzo o mismo sonido) con todo lo dicho? Una errata no cuenta. */
export function hasStrongContact(query: string, index: ContactEntry[]): boolean {
  const said = words(query);
  return !!said.length && index.some((e) => {
    const own = words(e.name);
    return said.every((w) => Math.min(Infinity, ...own.map((o) => wordScore(w, o))) <= 2);
  });
}

/** Lo que cuesta una palabra dicha que no casa con ninguna del nombre (P88: el dictado oye mal parte de un nombre largo). */
const MISSING = 10;

/**
 * Los contactos que mejor casan con lo dicho; a igual parecido, favoritos y nombres cortos primero. Si alguno casa con todo lo
 * dicho, solo salen esos. Si no (P88), valen los que casan con la mitad de las palabras o más y al menos con una de verdad
 * (igual, comienzo o mismo sonido): el dictado suele oír bien 2 o 3 palabras de un nombre de 6 y confundir el resto.
 */
export function searchContactIndex(query: string, index: ContactEntry[], limit = 8): ContactEntry[] {
  const said = words(query);
  if (!said.length) return [];
  const scored = index.map((entry) => {
    const own = words(entry.name);
    const each = said.map((w) => Math.min(Infinity, ...own.map((o) => wordScore(w, o))));
    const hits = each.filter(Number.isFinite);
    const score = each.reduce((t, x) => t + (Number.isFinite(x) ? x : MISSING), 0);
    return { entry, score, all: hits.length === said.length, partial: hits.length >= Math.ceil(said.length / 2) && hits.some((x) => x <= 2) };
  });
  const full = scored.filter((r) => r.all);
  return (full.length ? full : scored.filter((r) => r.partial))
    .sort((a, b) => a.score - b.score || Number(b.entry.starred) - Number(a.entry.starred) || a.entry.name.length - b.entry.name.length || a.entry.name.localeCompare(b.entry.name, 'es'))
    .slice(0, limit)
    .map((r) => r.entry);
}
