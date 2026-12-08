import type { ProviderMessage } from '@/providers/types';
import type { Message } from '@/types/chat';

/** 3,2 caracteres por token en español (medido con 422 textos reales y Qwen3, 2026-12-08) + 4 de formato por mensaje. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 3.2) + 4;

/** Al llenarse, el historial se recorta hasta esta parte del espacio (ver `firstKept`). */
const KEEP_AFTER_CUT = 0.6;

/** Lo que el modelo recibe de un mensaje: la pregunta, precedida de lo que la acompaña (internet, asistente). */
export const modelText = (m: Message) => {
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
 * Resumir lo antiguo en vez de descartarlo no está hecho: costaría una respuesta entera del modelo.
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

export function buildContext(messages: Message[], opts: ContextOptions): ProviderMessage[] {
  const reserve = opts.reserveTokens ?? Math.min(2048, Math.floor(opts.contextTokens / 4));
  const budget = Math.max(0, opts.contextTokens - reserve);
  const usable = relevant(messages.filter((m) => m.status !== 'error' && !(m.role === 'assistant' && !m.content.trim())));
  const turns = usable.map((m, i): ProviderMessage => {
    // Los resultados de internet solo acompañan a su propia pregunta: en turnos siguientes el modelo los citaba sin venir a cuento.
    const raw = i < usable.length - 1 && m.web?.context ? m.content : modelText(m);
    return { role: m.role, content: m.role === 'assistant' && opts.hide ? opts.hide(raw) : raw };
  });
  return turns.slice(firstKept(turns, budget));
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
