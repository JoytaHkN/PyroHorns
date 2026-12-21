/**
 * Rutinas propias (fase 4a, pedido el 2026-12-21): una frase que dispara varias órdenes seguidas («buenos días» → abre el
 * clima, pon música, llévame al trabajo). Cada paso es una orden normal de la planilla: lo que no entiende la planilla no se
 * acepta, así una rutina nunca depende del modelo. Por hora: se programa la frase en «Tareas programadas» (corre la rutina).
 * Puro: no toca el teléfono.
 */
import { foldText } from './assistant/template';
import type { Action } from './assistant/actions';
import { parseRoute } from './assistant/intents';
import { parseUiStep } from './assistant/extras';

export interface Routine {
  id: string;
  /** La frase que la dispara. */
  name: string;
  /** Órdenes, una por línea, tal como se dirían en el chat. */
  steps: string[];
  enabled: boolean;
}

/** Lo que nunca corre sin que lo veas: enviar un SMS siempre se confirma (P20). */
const NEEDS_CONFIRM: Action['type'][] = ['sms_send'];

export type StepResult = { text: string; ok: true; action: Action } | { text: string; ok: false; why: string };

export function parseStep(text: string, now: Date): StepResult {
  const ui = parseUiStep(text);
  if (ui) return { text, ok: true, action: { type: 'ui', ...ui } };
  const route = parseRoute(text, now);
  if (!route) return { text, ok: false, why: 'La planilla no entiende esta orden.' };
  if (route.kind !== 'action') return { text, ok: false, why: route.kind === 'question' ? route.text : 'Eso es una respuesta, no una acción.' };
  if (NEEDS_CONFIRM.includes(route.action.type)) return { text, ok: false, why: 'Enviar mensajes siempre se confirma a mano; no puede ir en una rutina.' };
  return { text, ok: true, action: route.action };
}

const norm = (s: string) => foldText(s).replace(/\s+/g, ' ').trim();

/** «buenos días», «activa la rutina buenos días», «ejecuta mi rutina de la noche». null si no es de ninguna. */
export function matchRoutine(text: string, routines: Routine[]): Routine | null {
  const t = norm(text);
  const bare = t.replace(/^(?:oye |hey |pyro )+/, '').replace(/^(?:(?:activa|ejecuta|inicia|lanza|pon|haz) )?(?:la |mi )?(?:rutina )(?:de |del |de la )?/, '');
  return routines.find((r) => r.enabled && [norm(r.name), `${norm(r.name)}`].some((n) => n && (n === t || n === bare))) ?? null;
}
