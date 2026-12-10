/**
 * Idiomas en clases cortas (pedido del 2026-12-10): cada una trae un par de sonidos y unas frases que los usan. El inglés está
 * ordenado a mano; los demás se reparten en orden.
 */
import type { Language } from './idiomas';

export interface Lesson {
  id: string;
  title: string;
  sounds: string[];
  phrases: string[];
}

const ENGLISH: Omit<Lesson, 'id'>[] = [
  { title: 'Saludar', sounds: ['h', 'i'], phrases: ['en-1', 'en-2', 'en-14'] },
  { title: 'Presentarte', sounds: ['sfinal', 'j'], phrases: ['en-3', 'en-4', 'en-12'] },
  { title: 'La lengua entre los dientes', sounds: ['th1', 'th2'], phrases: ['en-9', 'en-5', 'en-6'] },
  { title: 'Pedir y preguntar', sounds: ['v', 'sh'], phrases: ['en-10', 'en-11', 'en-13'] },
  { title: 'Cuando no entiendes', sounds: ['schwa', 'r'], phrases: ['en-7', 'en-8'] },
  { title: 'Las vocales', sounds: ['ae', 'ch'], phrases: ['en-6', 'en-10'] },
];

export function lessonsOf(language: Language): Lesson[] {
  if (language.id === 'en') return ENGLISH.map((l, i) => ({ ...l, id: `en-c${i + 1}` }));
  const count = Math.ceil(language.sounds.length / 2);
  // Reparto parejo: así ninguna clase se queda sin frases (y con ellas se perdían sus sonidos).
  const from = (i: number) => Math.floor((i * language.phrases.length) / count);
  return Array.from({ length: count }, (_, i) => ({
    id: `${language.id}-c${i + 1}`,
    title: `Clase ${i + 1}`,
    sounds: language.sounds.slice(i * 2, i * 2 + 2).map((s) => s.id),
    phrases: language.phrases.slice(from(i), from(i + 1)).map((p) => p.id),
  }));
}

/** La nota del micrófono (0–5) como respuesta del repaso: 0 «otra vez», 1 «difícil», 2 «bien». */
export const gradeFromScore = (score: number): 0 | 1 | 2 => (score >= 4 ? 2 : score >= 2 ? 1 : 0);
