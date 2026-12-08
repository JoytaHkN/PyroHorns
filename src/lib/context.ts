import type { ProviderMessage } from '@/providers/types';
import { DOC_MARK } from '@/lib/documents';
import { TOOL_MARK } from '@/lib/tools';
import type { Message, Summary } from '@/types/chat';

/** 3,2 caracteres por token en español (medido con 422 textos reales y Qwen3, 2026-12-08) + 4 de formato por mensaje. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 3.2) + 4;

/** Al llenarse, el historial se recorta hasta esta parte del espacio (ver `firstKept`). */
const KEEP_AFTER_CUT = 0.6;

/** Lo que el modelo recibe de un mensaje: la pregunta, precedida de lo que la acompaña (internet, asistente). */
export const modelText = (m: Message) => {
  // El resultado de una herramienta ya dice qué es: no es una pregunta del usuario.
  if (m.assist?.startsWith(TOOL_MARK)) return m.assist;
  const extra = m.role === 'user' ? [m.web?.context, m.assist].filter(Boolean) : [];
  return extra.length ? `${extra.join('\n\n')}\n\nPregunta: ${m.content}` : m.content;
};

export interface ContextOptions {
  /** Tamaño total del contexto del modelo, en tokens. */
  contextTokens: number;
  /** Tokens reservados para la respuesta. Por defecto, una cuarta parte del contexto (máx. 2048). */
  reserveTokens?: number;
  /** Se aplica a las respuestas anteriores antes de dárselas al modelo (datos privados, P61). */
  hide?: (text: string) => string;
  /** Resúmenes de lo que ya no cabe (etapa 1 de la v1). */
  summaries?: Summary[];
}

/**
 * Política de contexto (PLAN, sección 3):
 * - nunca se reenvía el razonamiento (`thinking`);
 * - se omiten los mensajes con error y las respuestas vacías;
 * - si no cabe todo, se descartan de golpe los mensajes más antiguos (por bloques, ver `firstKept`);
 * - el último mensaje del usuario siempre se incluye;
 * - una respuesta del modelo que se repitió igual se omite junto con su pregunta (si no, el modelo la copia sin parar,
 *   visto el 2026-11-30: «¿Qué te gustaría que le pregunte?»);
 * - con internet solo va el turno anterior: lo demás distraía a un modelo pequeño al resumir los resultados.
 * Lo recortado se sustituye por un resumen que el modelo prepara cuando no se está usando (`summaryDue`).
 */
/** Quita los turnos cuya respuesta salió repetida, y con internet todo lo anterior al último turno. */
export function relevant(messages: Message[]): Message[] {
  const key = (m: Message) => m.content.trim().toLowerCase();
  const times = new Map<string, number>();
  for (const m of messages) if (m.role === 'assistant' && m.content.trim()) times.set(key(m), (times.get(key(m)) ?? 0) + 1);
  const skip = new Set<number>();
  messages.forEach((m, i) => {
    if (m.role !== 'assistant' || (times.get(key(m)) ?? 0) < 2) return;
    skip.add(i);
    if (messages[i - 1]?.role === 'user' && i - 1 !== messages.length - 1) skip.add(i - 1);
  });
  const out = messages.filter((_, i) => !skip.has(i));
  const last = out[out.length - 1];
  return last?.role === 'user' && last.web?.context ? out.slice(-3) : out;
}

/**
 * Primer mensaje que se conserva. Quitar solo lo justo en cada turno cambiaba el principio del texto siempre, y el motor tenía que
 * releer todo el historial. Aquí, al llenarse, se recorta hasta el 60 % y el principio no se mueve durante muchos turnos. Se calcula
 * recorriendo la conversación desde el comienzo, así da lo mismo en cada turno sin guardar nada.
 */
function firstKept(turns: ProviderMessage[], budget: number): number {
  const cost = turns.map((t) => estimateTokens(t.content));
  let start = 0;
  let used = 0;
  for (let i = 0; i < turns.length; i++) {
    used += cost[i]!;
    if (used <= budget) continue;
    // El último mensaje nunca se quita, y no se empieza por una respuesta sin su pregunta.
    while (start < i && (used > budget * KEEP_AFTER_CUT || turns[start]!.role === 'assistant')) used -= cost[start++]!;
  }
  return start;
}

/** Lo que el modelo recibiría sin recortar, con el id de cada mensaje y el espacio disponible. */
function plan(messages: Message[], opts: ContextOptions) {
  const reserve = opts.reserveTokens ?? Math.min(2048, Math.floor(opts.contextTokens / 4));
  const budget = Math.max(0, opts.contextTokens - reserve);
  const usable = relevant(messages.filter((m) => m.status !== 'error' && !(m.role === 'assistant' && !m.content.trim())));
  const turns = usable.map((m, i): ProviderMessage => {
    // Los resultados de internet solo acompañan a su propia pregunta: en turnos siguientes el modelo los citaba sin venir a cuento.
    const old = i < usable.length - 1 && (m.web?.context || m.assist?.startsWith(DOC_MARK));
    const raw = old ? m.content : modelText(m);
    return { role: m.role, content: m.role === 'assistant' && opts.hide ? opts.hide(raw) : raw };
  });
  return { budget, turns, ids: usable.map((m) => m.id), start: firstKept(turns, budget) };
}

/** El resumen que cubre el tramo recortado: el más avanzado que no pase del primer mensaje conservado. */
function summaryFor(ids: string[], start: number, summaries: Summary[] = []): Summary | undefined {
  let best: Summary | undefined;
  let at = 0;
  for (const s of summaries) {
    const i = ids.indexOf(s.upTo);
    if (i > at && i <= start) [best, at] = [s, i];
  }
  return best;
}

export function buildContext(messages: Message[], opts: ContextOptions): ProviderMessage[] {
  const { turns, ids, start } = plan(messages, opts);
  const kept = turns.slice(start);
  const summary = start > 0 ? summaryFor(ids, start, opts.summaries) : undefined;
  if (summary && kept[0]) kept[0] = { ...kept[0], content: `Resumen de lo hablado antes: ${summary.text}\n\n${kept[0].content}` };
  return kept;
}

/** Parte del espacio a partir de la que se prepara el resumen, antes de que haga falta recortar. */
const SUMMARIZE_AT = 0.8;
/** Texto que se le da a resumir como mucho (≈ 1900 tokens): resumir no debe tardar minutos. */
const SUMMARY_INPUT_CHARS = 6000;

/**
 * ¿Toca preparar un resumen? Se hace antes de llenarse, con lo que se recortará la próxima vez; así al recortar ya está y el
 * principio del historial cambia una sola vez. Devuelve hasta dónde cubre y la orden para el modelo.
 */
export function summaryDue(messages: Message[], opts: ContextOptions): { upTo: string; prompt: string } | null {
  const { budget, turns, ids, start } = plan(messages, opts);
  const cost = turns.map((t) => estimateTokens(t.content));
  let used = cost.slice(start).reduce((n, c) => n + c, 0);
  if (used <= budget * SUMMARIZE_AT) return null;
  let next = start;
  while (next < turns.length - 1 && (used > budget * KEEP_AFTER_CUT || turns[next]!.role === 'assistant')) used -= cost[next++]!;
  // Si ya hay uno preparado para más adelante, vale: rehacerlo en cada turno gastaría batería.
  if (next <= start || (opts.summaries ?? []).some((s) => ids.indexOf(s.upTo) > start)) return null;
  const previous = summaryFor(ids, start, opts.summaries);
  const from = previous ? ids.indexOf(previous.upTo) : 0;
  const talk = turns
    .slice(from, next)
    .map((t) => `${t.role === 'user' ? 'Usuario' : 'Asistente'}: ${t.content.replace(/\s+/g, ' ').slice(0, 700)}`)
    .join('\n')
    .slice(-SUMMARY_INPUT_CHARS);
  const prompt =
    'Resume en un solo párrafo, en español y en menos de 90 palabras, lo importante de esta conversación: datos, decisiones y lo ' +
    'pendiente. Responde solo con el resumen.\n\n' +
    (previous ? `Resumen anterior: ${previous.text}\n` : '') +
    talk;
  return { upTo: ids[next]!, prompt };
}

/** Tokens estimados de una conversación (para el contador de la barra superior). */
export const conversationTokens = (messages: Message[]) =>
  messages.reduce((n, m) => n + (m.content ? estimateTokens(modelText(m)) : 0), 0);

/** 950 → "950", 4300 → "4.3K"; los contextos (múltiplos de 1024) salen exactos: 8192 → "8K". */
export const formatTokens = (n: number) => {
  if (n < 1000) return `${n}`;
  if (n % 1024 === 0) return `${n / 1024}K`;
  return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
};
