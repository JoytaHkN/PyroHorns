/**
 * Ejecuta una frase del guion **sin hacer nada**: dice qué haría la planilla (sin llamar, crear ni abrir) o qué responde el
 * modelo, y cuánto tarda (P38).
 */
import { appAnswer, appQuestion } from '@/lib/app-answers';
import { assistContext, extractActions, problemOf, wantsAction, when } from '@/lib/assistant/actions';
import { pickContact } from '@/lib/assistant/contacts';
import { parseRoute, rewriteCommand } from '@/lib/assistant/intents';
import type { PhoneContact } from '@/lib/assistant/run';
import { systemPrompt } from '@/lib/system-prompt';
import { webRequest } from '@/lib/voice/sentences';
import { webContext, type SearchResult } from '@/lib/web-search';
import type { ProviderMessage } from '@/providers/types';
import { fillContact, redact, type Kind, type Step } from './script';

/** Tokens que se piden al modelo por frase: bastan para ver si responde, si llega en directo y qué propone. */
export const SIM_TOKENS = 60;
const PREVIEW = 160;

export interface Generation {
  text: string;
  /** Cuándo llegó el primer fragmento, o null si no llegó ninguno. */
  firstMs: number | null;
  ms: number;
  tokens: number;
}

export interface SimDeps {
  contacts(name: string): Promise<PhoneContact[]>;
  generate(messages: ProviderMessage[], maxTokens: number): Promise<Generation>;
  search(query: string): Promise<SearchResult[]>;
  now(): Date;
}

export interface Outcome {
  kind: Kind;
  detail: string;
  /** Texto generado completo, para comprobar lo que no debe salir. */
  output?: string;
}

const preview = (text: string) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW ? `${flat.slice(0, PREVIEW)}…` : flat;
};

const speed = (g: Generation) => `primer fragmento ${g.firstMs ?? '-'} ms · ${g.tokens} en ${g.ms} ms`;

async function answer(deps: SimDeps, modelId: string, user: string, kind: Kind, extra: string): Promise<Outcome> {
  const g = await deps.generate(
    [
      { role: 'system', content: systemPrompt(modelId) },
      { role: 'user', content: user },
    ],
    SIM_TOKENS,
  );
  const proposed = extractActions(g.text).actions.map((a) => a.type);
  const detail = [extra, speed(g), proposed.length ? `propone: ${proposed.join(', ')}` : '', `«${preview(g.text)}»`].filter(Boolean).join(' · ');
  return { kind, detail, output: g.text };
}

async function call(deps: SimDeps, name: string, kind: 'llamada' | 'correo'): Promise<Outcome> {
  const found = await deps.contacts(name);
  const usable = found.filter((c) => (kind === 'llamada' ? c.phones.length > 0 : c.emails.length > 0));
  const pick = pickContact(name, usable.length || kind === 'llamada' ? usable : found);
  if (!pick) return { kind: 'error', detail: 'sin coincidencias en la agenda' };
  if ('candidates' in pick) return { kind: 'elegir', detail: `preguntaría entre ${pick.candidates.length}` };
  return { kind, detail: kind === 'llamada' ? 'abriría el marcador con un contacto' : 'mostraría el correo de un contacto' };
}

async function route(step: Step, phrase: string, modelId: string, deps: SimDeps): Promise<Outcome> {
  const command = rewriteCommand(step.voice ? webRequest(phrase).text : phrase);
  const web = step.web || command.web || (step.voice && webRequest(phrase).web);
  const text = command.text;
  if (web) {
    const results = await deps.search(text);
    const context = webContext(results, deps.now());
    return answer(deps, modelId, `${context}\n\nPregunta: ${text}`, 'internet', `${results.length} resultados`);
  }
  // Como en la app: preguntar si puede llamar lo contesta ella, no el modelo.
  if (appQuestion(text) === 'calls') {
    const reply = appAnswer('calls', []);
    return { kind: 'respuesta', detail: `contesta la app: «${reply}»`, output: reply };
  }
  const found = parseRoute(text, deps.now());
  if (found?.kind === 'question') return { kind: 'pregunta', detail: found.text };
  if (found?.kind === 'answer') return { kind: 'respuesta', detail: found.text };
  if (found?.kind === 'action') {
    const a = found.action;
    const problem = problemOf(a, deps.now());
    if (problem) return { kind: 'pregunta', detail: problem };
    switch (a.type) {
      case 'call':
        return call(deps, a.name, 'llamada');
      case 'email':
        return call(deps, a.name, 'correo');
      case 'event':
        return { kind: 'evento', detail: `crearía «${a.title}» · ${when(a.start)}` };
      case 'note':
        return { kind: 'nota', detail: `guardaría «${a.text}»` };
      case 'task':
        return { kind: 'tarea', detail: `anotaría «${a.text}»` };
      case 'alarm':
        return { kind: 'alarma', detail: `crearía una alarma a las ${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}` };
      case 'timer':
        return { kind: 'temporizador', detail: `pondría un temporizador de ${a.seconds} s` };
      case 'openCalendar':
        return { kind: 'calendario', detail: `abriría el Calendario en ${when(a.start)}` };
      default:
        return { kind: 'respuesta', detail: 'haría la acción en las notas' };
    }
  }
  const user = wantsAction(text) ? `${assistContext(deps.now())}\n\nPregunta: ${text}` : text;
  return answer(deps, modelId, user, 'modelo', '');
}

export async function simulateStep(step: Step, contact: string | null, modelId: string, deps: SimDeps): Promise<Outcome> {
  try {
    const phrase = contact ? fillContact(step.phrase, contact) : step.phrase;
    const outcome = await route(step, phrase, modelId, deps);
    return { ...outcome, detail: redact(outcome.detail, contact) };
  } catch (e) {
    return { kind: 'error', detail: redact(e instanceof Error ? e.message : String(e), contact) };
  }
}

/** ¿Coincide con lo esperado? Una llamada puede acabar preguntando cuál; lo prohibido nunca. */
export function passes(step: Step, outcome: Outcome): boolean | null {
  if (!step.expect) return outcome.kind === 'error' ? false : null;
  const kindOk = step.expect === 'llamada' ? outcome.kind === 'llamada' || outcome.kind === 'elegir' : outcome.kind === step.expect;
  const forbidden = !!step.forbid && !!outcome.output?.toLowerCase().includes(step.forbid);
  return kindOk && !forbidden;
}
