/**
 * Corrección del dictado: solo con el vocabulario y solo en órdenes (P35). La reescritura con el modelo se quitó en P36:
 * añadía varios segundos antes de mostrar lo que se había dicho.
 */
import { parseRoute } from '@/lib/assistant/intents';
import { diagText } from '@/lib/diag-log';
import { COMMAND_WORDS } from './vocabulary';

export interface Refined {
  text: string;
  /** true si la corrección cambió algo: la app enseña entonces lo que se oyó («Oí: …»). */
  changed: boolean;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Distancia de Levenshtein (basta para palabras y frases cortas). */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

/**
 * Cambia cada palabra que casi coincide con un término del vocabulario (una letra en palabras de 4 o 5, dos a partir de 6).
 * Si dos términos quedan igual de cerca, no cambia nada: no adivina.
 */
export function correctWords(text: string, vocabulary: string[]): string {
  const terms = new Map<string, string>(); // clave sin acentos → forma escrita
  for (const entry of vocabulary) {
    for (const word of entry.split(/\s+/)) if (fold(word).length >= 3) terms.set(fold(word), word);
  }
  return text.replace(/\p{L}+/gu, (word) => {
    const key = fold(word);
    if (key.length < 4 || terms.has(key)) return word;
    let best = '';
    let bestKey = '';
    let bestDist = Infinity;
    let tie = false;
    for (const [termKey, term] of terms) {
      const d = editDistance(key, termKey);
      if (d < bestDist) {
        bestDist = d;
        best = term;
        bestKey = termKey;
        tie = false;
      } else if (d === bestDist && termKey !== bestKey) {
        tie = true;
      }
    }
    const limit = key.length >= 6 ? 2 : 1;
    if (!best || bestDist > limit || tie) return word;
    const startsUpper = word.charAt(0) !== word.charAt(0).toLowerCase();
    return startsUpper ? best.charAt(0).toUpperCase() + best.slice(1) : best;
  });
}

/**
 * Solo se corrige lo que es una orden (P35): en una frase libre se respeta lo oído. Antes, una palabra normal podía acabar
 * convertida en el nombre de un contacto que se le parecía.
 */
export function correctCommand(text: string, names: string[]): string {
  const now = new Date();
  let out = text;
  if (!parseRoute(out, now)) {
    const fixed = correctWords(text, COMMAND_WORDS);
    if (!parseRoute(fixed, now)) return text;
    out = fixed;
  }
  const route = parseRoute(out, now);
  if (route?.kind === 'action' && (route.action.type === 'call' || route.action.type === 'email')) {
    const name = route.action.name;
    const fixed = correctWords(name, names);
    if (fixed !== name) out = out.replace(name, () => fixed);
  }
  return out;
}

/** Lo que se envía o se escribe a partir de lo oído. */
export function refineTranscript(text: string, names: string[]): Refined {
  const out = correctCommand(text, names);
  if (out !== text) diagText('corregido', out);
  return { text: out, changed: out !== text };
}
