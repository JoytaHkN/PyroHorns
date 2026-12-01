/** A qué contacto se refiere un nombre dicho o escrito (P32-2). */
import { spellOrdinals } from './contact-search';
import type { PhoneContact } from './run';

/** Candidatos que se ofrecen para tocar. */
const MAX_CHOICES = 5;

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const words = (s: string) => spellOrdinals(fold(s)).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export type ContactPick = { contact: PhoneContact } | { candidates: PhoneContact[] } | null;

/**
 * Se elige solo si no hay duda: el nombre completo, o un único contacto con todas las palabras dichas enteras.
 * Un comienzo de palabra («Bar» en «Barra») no basta: se ofrecen los candidatos. Con `exact` (el usuario tocó uno),
 * vale únicamente el nombre completo.
 */
export function pickContact(name: string, list: PhoneContact[], exact = false): ContactPick {
  const same = list.filter((c) => fold(c.name) === fold(name));
  if (exact) return same[0] ? { contact: same[0] } : null;
  if (!list.length) return null;
  if (same.length === 1) return { contact: same[0]! };
  const wanted = words(name);
  const whole = list.filter((c) => {
    const own = words(c.name);
    return wanted.every((w) => own.includes(w));
  });
  if (whole.length === 1) return { contact: whole[0]! };
  return { candidates: (whole.length ? whole : list).slice(0, MAX_CHOICES) };
}

const ORDINALS: Record<string, number> = {
  primero: 0, primera: 0, uno: 0, segundo: 1, segunda: 1, dos: 1, tercero: 2, tercera: 2, tres: 2,
  cuarto: 3, cuarta: 3, cuatro: 3, quinto: 4, quinta: 4, cinco: 4,
};

/** Qué candidato se dijo («Ana Soto», «a Soto», «el segundo»), o null si no queda claro (P34-4). */
export function matchChoice(text: string, choices: string[]): string | null {
  const said = fold(text)
    .replace(/^[\s¿¡]+|[\s.,;:!?]+$/g, '')
    .replace(/^(?:(?:llama|marca)\s+)?(?:(?:a|al|el|la)\s+)+/, '');
  const ordinal = ORDINALS[said];
  if (ordinal !== undefined) return choices[ordinal] ?? null;
  // «2», «número 2», «el 2»: la posición en la lista numerada de la pantalla.
  const digit = said.match(/^(?:numero\s+|el\s+)?(\d{1,2})$/);
  if (digit) return choices[Number(digit[1]) - 1] ?? null;
  const wanted = words(said);
  if (!wanted.length) return null;
  const same = choices.filter((c) => fold(c) === said);
  if (same.length === 1) return same[0]!;
  const whole = choices.filter((c) => wanted.every((w) => words(c).includes(w)));
  return whole.length === 1 ? whole[0]! : null;
}
