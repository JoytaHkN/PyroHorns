/**
 * Preferencias de «Mi perfil» que cambian cómo responde el asistente: idioma, estilo, nivel de detalle y forma de tratamiento.
 * Puro (sin el teléfono). «auto» no añade nada: el asistente se comporta como antes. Estas frases entran en la instrucción
 * del modelo (`instructionFor`), así que lo que el usuario elige aquí es lo que el modelo recibe, y la vista de privacidad lo muestra.
 */
import type { Presentacion } from './bloques-ricos';

export type ReplyLanguage = 'auto' | 'es' | 'en' | 'pt' | 'fr' | 'de' | 'it';
export type ReplyStyle = 'auto' | 'cercano' | 'formal';
export type ReplyDetail = 'auto' | 'breve' | 'normal' | 'detallado';
export type Address = 'auto' | 'apodo' | 'nombre' | 'ninguno';

export interface ProfilePrefs {
  language: ReplyLanguage;
  style: ReplyStyle;
  detail: ReplyDetail;
  address: Address;
  /** «Estilo de respuesta» (P029): cómo presenta la información. Opcional para las preferencias guardadas antes. */
  presentation?: Presentacion;
}

export const DEFAULT_PREFS: ProfilePrefs = { language: 'auto', style: 'auto', detail: 'auto', address: 'auto', presentation: 'adaptativo' };

export const LANGUAGE_NAMES: Record<Exclude<ReplyLanguage, 'auto'>, string> = {
  es: 'español',
  en: 'inglés',
  pt: 'portugués',
  fr: 'francés',
  de: 'alemán',
  it: 'italiano',
};

/** Qué dice cada nivel de detalle. «auto» deja la regla de siempre de `systemPrompt`. */
export const DETAIL_TEXT: Record<Exclude<ReplyDetail, 'auto'>, string> = {
  breve: 'Responde de forma breve y directa; extiéndete solo si lo pide.',
  normal: 'Responde con un nivel de detalle equilibrado: lo necesario, y una breve explicación cuando ayude.',
  detallado: 'Responde con detalle: explica el razonamiento paso a paso y da ejemplos cuando ayuden.',
};

const STYLE_TEXT: Record<Exclude<ReplyStyle, 'auto'>, string> = {
  cercano: 'Usa un tono cercano y natural, tuteando al usuario.',
  formal: 'Usa un tono formal y respetuoso, tratando al usuario de usted.',
};

/** Valor de un campo del perfil que el modelo recibe (`Nombre: Ana` → `Ana`). */
const valueOf = (shared: string[], label: string): string | undefined => {
  const hit = shared.find((l) => l.startsWith(`${label}: `));
  return hit ? hit.slice(label.length + 2).trim() : undefined;
};

/**
 * Frases de preferencias para el modelo. `shared` es lo que el modelo ya recibe del perfil (nunca algo que el usuario no comparte):
 * el tratamiento solo nombra al usuario con un dato que el asistente tiene permitido usar.
 */
export function preferencesPrompt(prefs: ProfilePrefs, shared: string[] = []): string {
  const out: string[] = [];
  if (prefs.language !== 'auto') out.push(`Responde siempre en ${LANGUAGE_NAMES[prefs.language]}, aunque el usuario escriba en otro idioma, salvo que pida expresamente otro.`);
  if (prefs.style !== 'auto') out.push(STYLE_TEXT[prefs.style]);
  if (prefs.address === 'ninguno') out.push('No llames al usuario por su nombre ni por su apodo.');
  else if (prefs.address !== 'auto') {
    const nick = valueOf(shared, 'Apodo');
    const name = valueOf(shared, 'Nombre');
    const call = prefs.address === 'apodo' ? (nick ?? name) : (name ?? nick);
    if (call) out.push(`Llama al usuario «${call.split(/\s+/)[0]}».`);
  }
  return out.join(' ');
}
