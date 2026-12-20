/**
 * Datos de contacto del perfil (P61, opción c): correo, teléfono y dirección no llegan a ningún modelo (un modelo pequeño
 * los recitaba ante una frase mal oída). Si se preguntan, los contesta la app. Puro, sin el teléfono.
 */
import { fieldLabel, scopeOf, type ProfileScope } from '@/data/profile';
import type { ProfileEntry } from '@/types/chat';

export type PrivateField = 'correo' | 'telefono' | 'direccion' | 'codigo_postal';
const PRIVATE: readonly string[] = ['correo', 'telefono', 'direccion', 'codigo_postal'];
const HIDDEN = '(dato privado)';
// En las notas libres no hay campos: se reconocen los correos y los números de 9 cifras o más.
const EMAIL = /[^\s@|,;]+@[^\s@|,;]+\.\p{L}{2,}/gu;
const PHONE = /\+?\d(?:[ .-]?\d){8,}/g;

const mask = (text: string) => text.replace(EMAIL, HIDDEN).replace(PHONE, HIDDEN);

/** Lo del perfil que sí recibe el modelo. `use`: apartados que el usuario deja usar al asistente (sin él, los dos, como siempre). */
export function sharedProfile(profile: ProfileEntry[], use: Record<ProfileScope, boolean> = { identidad: true, contexto: true }): string[] {
  // Primero lo que el usuario no comparte (apartado apagado o nota marcada); después, las reglas de siempre (P61 incluida).
  profile = profile.filter((p) => use[scopeOf(p.field)] && p.share !== false);
  // Nombre y apellidos van juntos: por separado el modelo repetía el apellido (y si el nombre ya lo trae, no se duplica).
  const surname = profile.find((p) => p.field === 'apellidos')?.text.trim();
  const named = profile.some((p) => p.field === 'nombre');
  return profile
    .filter((p) => p.field !== 'foto' && !PRIVATE.includes(p.field ?? '') && !(named && p.field === 'apellidos'))
    .map((p) =>
      p.field === 'nombre' && surname && !p.text.toLowerCase().includes(surname.toLowerCase()) ? { ...p, text: `${p.text.trim()} ${surname}` } : p,
    )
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
const ITEM = '(?:numero (?:de )?)?(correo|email|mail|telefono|numero|celular|direccion|domicilio|codigo postal)(?: (?:electronico|telefonico|de telefono|de celular|de correo))?';
const MINE = new RegExp(`^${LEAD}(?:cual(?:es)? (?:es|son|era) )?mi ${ITEM}$`);
// Lo que sigue a una «y»: «… y mi número».
const ALSO = new RegExp(`^(?:(?:cual es|tambien) )?(?:mi )?${ITEM}$`);
// «¿Qué teléfono tengo?» pregunta por el aparato: ese lo contesta el modelo con los datos del equipo.
const HAVE = new RegExp(`^${LEAD}que (correo|email|direccion|numero|codigo postal)(?: de telefono)? tengo$`);
const LIVE = new RegExp(`^${LEAD}donde vivo$`);

function fieldOf(what: string): PrivateField {
  if (what === 'correo' || what === 'email' || what === 'mail') return 'correo';
  if (what === 'direccion' || what === 'domicilio') return 'direccion';
  return what === 'codigo postal' ? 'codigo_postal' : 'telefono';
}

/** Datos privados propios que pregunta la frase; null si pregunta o pide otra cosa. */
export function privateQuestion(text: string): PrivateField[] | null {
  const parts = fold(text).split(' y ').filter(Boolean);
  const fields: PrivateField[] = [];
  for (const [i, part] of parts.entries()) {
    const what = i === 0 ? (LIVE.test(part) ? 'direccion' : (MINE.exec(part) ?? HAVE.exec(part))?.[1]) : ALSO.exec(part)?.[1];
    if (!what) return null;
    fields.push(fieldOf(what));
  }
  return fields.length ? [...new Set(fields)] : null;
}

export function privateAnswer(fields: PrivateField[], profile: ProfileEntry[]): string {
  return fields
    .map((field) => {
      const value = profile.find((p) => p.field === field)?.text.trim();
      const label = fieldLabel(field).toLowerCase();
      return value ? `Tu ${label}: ${value}.` : `No tengo tu ${label}. Puedes escribirlo en Mi perfil → Mi identidad.`;
    })
    .join('\n');
}
