/**
 * Calificar una pronunciación (la idea de Mimora, MIT): se le pide al alumno repetir una frase, whisper la transcribe en ese idioma y se
 * compara palabra por palabra con la frase. Nota de 0 a 5 y las palabras a corregir. Puro.
 */
export type SpeechLang = 'en' | 'zh' | 'ru' | 'de' | 'fr';

const strip = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');

/** Palabras (o caracteres, en chino) sin signos, mayúsculas ni tildes. */
export function tokens(text: string, lang: SpeechLang): string[] {
  const clean = strip(text.toLowerCase().replace(/ё/g, 'е')).replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return lang === 'zh' ? [...clean.replace(/\s+/g, '')] : clean.split(/\s+/).filter(Boolean);
}

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length]!;
}

/** Misma palabra, o casi: una letra de diferencia se perdona en palabras de 5 o más letras (whisper también se equivoca). */
const same = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && distance(a, b) <= 1);

export interface Scored {
  /** De 0 a 5. */
  grade: number;
  correct: number;
  total: number;
  words: { word: string; ok: boolean }[];
}

export function scoreSpeech(target: string, heard: string, lang: SpeechLang): Scored {
  const want = tokens(target, lang);
  const got = tokens(heard, lang);
  // Subsecuencia común más larga: lo dicho en el orden correcto.
  const table = Array.from({ length: want.length + 1 }, () => new Array<number>(got.length + 1).fill(0));
  for (let i = 1; i <= want.length; i++)
    for (let j = 1; j <= got.length; j++)
      table[i]![j] = same(want[i - 1]!, got[j - 1]!) ? table[i - 1]![j - 1]! + 1 : Math.max(table[i - 1]![j]!, table[i]![j - 1]!);
  const ok = new Array<boolean>(want.length).fill(false);
  for (let i = want.length, j = got.length; i > 0 && j > 0; ) {
    if (same(want[i - 1]!, got[j - 1]!)) {
      ok[i - 1] = true;
      i--;
      j--;
    } else if (table[i - 1]![j]! >= table[i]![j - 1]!) i--;
    else j--;
  }
  const correct = ok.filter(Boolean).length;
  const total = want.length;
  return { grade: total ? Math.round((5 * correct) / total) : 0, correct, total, words: want.map((word, i) => ({ word, ok: ok[i]! })) };
}
