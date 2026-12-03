/**
 * «Muéstrame el calendario», «¿dónde quedó agendado?», «abre mis alarmas»: la app abre la pantalla, sin el modelo (pedido el
 * 2026-12-01: respondía que no tenía acceso). Pura, sin el teléfono.
 */
import { dateFromText } from './slots';

export type ViewRequest = { view: 'alarms' } | { view: 'calendar'; last: boolean; start?: number };

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const SHOW = String.raw`\b(?:abre|abrir|abreme|muestra|muestrame|mostrar|mostrarme|ensena|ensename|ensenar|ver|revisa|revisar)\b`;
const MADE = String.raw`(?:agendaste|guardaste|creaste|anotaste)`;
const LAST = new RegExp(String.raw`\b(?:donde|cuando) quedo (?:agendad|guardad)|\b(?:fecha|evento|cita|hora|reunion) que (?:recien |acabas de )?${MADE}`);
const LAST_IN_CALENDAR = new RegExp(String.raw`\b${MADE}\b|\brecien\b|\bquedo (?:agendad|guardad)`);
/** P89: «abre el evento (en el calendario)», «muéstrame esa cita»: sin fecha, es el último evento guardado (antes abría hoy). */
const THAT_EVENT = new RegExp(String.raw`${SHOW}\s+(?:el|ese|este|esa|esta|la|mi)\s+(?:evento|cita|reunion)\b`);

export function viewRequest(text: string, now = new Date()): ViewRequest | null {
  const t = fold(text);
  if (new RegExp(`${SHOW}.*\\b(?:alarmas?|reloj)\\b`).test(t) || /\bque alarmas tengo\b/.test(t)) return { view: 'alarms' };
  const calendar = new RegExp(`${SHOW}.*\\bcalendario\\b`).test(t);
  if (LAST.test(t) || THAT_EVENT.test(t) || (calendar && LAST_IN_CALENDAR.test(t))) return { view: 'calendar', last: true };
  if (!calendar) return null;
  const date = dateFromText(text, now);
  return { view: 'calendar', last: false, ...(date ? { start: date.getTime() } : {}) };
}
