/**
 * Datos de contacto del perfil (P61, opción c): correo, teléfono y dirección no llegan a ningún modelo (un modelo pequeño
 * los recitaba ante una frase mal oída). Si se preguntan, los contesta la app. Puro, sin el teléfono.
 */
import { fieldLabel } from '@/data/profile';
import type { ProfileEntry } from '@/types/chat';

export type PrivateField = 'correo' | 'telefono' | 'direccion' | 'codigo_postal';
const PRIVATE: readonly string[] = ['correo', 'telefono', 'direccion', 'codigo_postal'];
const HIDDEN = '(dato privado)';
// En las notas libres no hay campos: se reconocen los correos y los números de 9 cifras o más.
const EMAIL = /[^\s@|,;]+@[^\s@|,;]+\.\p{L}{2,}/gu;
const PHONE = /\+?\d(?:[ .-]?\d){8,}/g;

const mask = (text: string) => text.replace(EMAIL, HIDDEN).replace(PHONE, HIDDEN);

/** Lo del perfil que sí recibe el modelo. */
export function sharedProfile(profile: ProfileEntry[]): string[] {
  return profile
    .filter((p) => p.field !== 'foto' && !PRIVATE.includes(p.field ?? ''))
    .map((p) => (p.field ? `${fieldLabel(p.field)}: ${p.text}` : mask(p.text)));
}

/** Valores que no deben llegar al modelo: los campos privados y lo reconocido en las notas. */
function privateValues(profile: ProfileEntry[]): string[] {
  return profile.flatMap((p) => {
    if (PRIVATE.includes(p.field ?? '')) return [p.text.trim()];
    return p.field ? [] : [...(p.text.match(EMAIL) ?? []), ...(p.text.match(PHONE) ?? [])];
  });
}

export const hasPrivate = (profile: ProfileEntry[]) => privateValues(profile).some(Boolean);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Quita esos valores de un texto (las respuestas anteriores), aunque cambien mayúsculas o los espacios de un número. */
export function hidePrivate(text: string, profile: ProfileEntry[]): string {
  return privateValues(profile).reduce((out, value) => {
    const digits = value.replace(/\D/g, '');
    const isNumber = /^[+\d\s().-]+$/.test(value);
    if (isNumber) {
      if (digits.length < 5) return out;
      // Con o sin el prefijo del país: basta con que coincidan las últimas 9 cifras.
      const tail = digits.slice(-9).split('').join('[\\s().-]*');
      return out.replace(new RegExp(`(?:\\+?[\\d\\s().-]{0,6})?${tail}`, 'g'), ` ${HIDDEN}`);
    }
    return value.length < 6 ? out : out.replace(new RegExp(escape(value), 'gi'), HIDDEN);
  }, text);
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = '(?:(?:oye|hola|y|dime|dame|sabes|conoces|muestrame|recuerdame|me dices|me puedes decir|puedes decirme) )*';
const WHAT = '(correo|email|mail|telefono|numero|celular|direccion|domicilio|codigo postal)';
const MINE = new RegExp(`^${LEAD}(?:cual (?:es|era) )?mi (?:numero de )?${WHAT}(?: (?:electronico|de telefono|de celular))?$`);
// «¿Qué teléfono tengo?» pregunta por el aparato: ese lo contesta el modelo con los datos del equipo.
const HAVE = new RegExp(`^${LEAD}que (correo|email|direccion|numero|codigo postal)(?: de telefono)? tengo$`);
const LIVE = new RegExp(`^${LEAD}donde vivo$`);

/** ¿La frase pregunta por un dato privado propio? */
export function privateQuestion(text: string): PrivateField | null {
  const t = fold(text);
  if (LIVE.test(t)) return 'direccion';
  const what = (MINE.exec(t) ?? HAVE.exec(t))?.[1];
  if (!what) return null;
  if (what === 'correo' || what === 'email' || what === 'mail') return 'correo';
  if (what === 'direccion' || what === 'domicilio') return 'direccion';
  return what === 'codigo postal' ? 'codigo_postal' : 'telefono';
}

export function privateAnswer(field: PrivateField, profile: ProfileEntry[]): string {
  const value = profile.find((p) => p.field === field)?.text.trim();
  const label = fieldLabel(field).toLowerCase();
  return value ? `Tu ${label}: ${value}.` : `No tengo tu ${label}. Puedes escribirlo en Ajustes → «Lo que el asistente sabe de ti».`;
}
