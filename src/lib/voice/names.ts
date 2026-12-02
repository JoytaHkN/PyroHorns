/**
 * Nombres de la agenda con Canary, Parakeet y Moonshine (P48): no admiten pistas, así que fallaban los contactos. Cuando lo
 * oído parece pedir un nombre que no está en la agenda, se transcribe el mismo audio con whisper base (que sí recibe los
 * contactos) y se usa lo suyo solo si lleva a un contacto. Lógica sin el móvil.
 */
import { appQuestion } from '@/lib/app-answers';
import { agendaQuery } from '@/lib/assistant/agenda';
import { parseRoute } from '@/lib/assistant/intents';
import { viewRequest } from '@/lib/assistant/views';
import { noteQuery } from '@/lib/assistant/notes-query';
import { privateQuestion } from '@/lib/profile-private';
import { editDistance } from './refine';

/** ¿Algún contacto casa con este nombre? */
export type HasContact = (name: string) => boolean;

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
const COMMON = /^(si|no|vale|ok|bueno|gracias|hola|para|stop|cancela|hazlo|dale|claro)$/;
// Un nombre dicho solo es corto; con 6, frases normales («el niño llega mañana») sumaban 1,5–2,3 s de repaso.
const MAX_WORDS = 3;

/** El nombre que pide una orden de llamar, escribir por WhatsApp o enviar un correo; null si no es una de esas. */
function contactName(text: string, now: Date): string | null {
  const route = parseRoute(text, now);
  return route?.kind === 'action' && (route.action.type === 'call' || route.action.type === 'email') ? route.action.name : null;
}

/** Con el globo encendido, las órdenes («llama a…», «agenda…») y las respuestas «sí» o «no» no van a internet. */
export function goesToWeb(text: string, now = new Date()): boolean {
  return !COMMON.test(fold(text)) && !parseRoute(text, now) && !viewRequest(text, now) && !appQuestion(text) && !privateQuestion(text) && !agendaQuery(text, now) && noteQuery(text) === null;
}

export function needsContactCheck(text: string, has: HasContact, now = new Date()): boolean {
  const name = contactName(text, now);
  if (name !== null) return !has(name);
  // Una pregunta o algo que la app ya sabe hacer no es un nombre: sin repaso, que añade más de un segundo.
  if (parseRoute(text, now) || viewRequest(text, now) || appQuestion(text) || privateQuestion(text) || noteQuery(text) !== null || /[¿?]/.test(text)) return false;
  const plain = fold(text);
  // Una frase corta que no es orden ni respuesta puede ser un nombre dicho solo, o una orden mal oída.
  return !!plain && !COMMON.test(plain) && plain.split(/\s+/).length <= MAX_WORDS && !has(plain);
}

export function pickByContacts(heard: string, whisper: string, has: HasContact, now = new Date()): string {
  if (!whisper || !needsContactCheck(heard, has, now)) return heard;
  const name = contactName(whisper, now);
  // Orden de contacto que whisper sí entendió y cuyo nombre está en la agenda.
  if (name !== null) return has(name) ? whisper : heard;
  const a = fold(heard);
  const b = fold(whisper);
  // Nombre dicho solo: tiene que parecerse a lo oído, para no cambiar una frase cualquiera por un contacto.
  const close = editDistance(a, b) <= Math.ceil(Math.max(a.length, b.length) * 0.65);
  return b && b.split(/\s+/).length <= 4 && close && has(b) ? whisper : heard;
}
