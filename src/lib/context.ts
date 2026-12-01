import type { ProviderMessage } from '@/providers/types';
import type { Message } from '@/types/chat';

/** ~4 caracteres por token + 4 de formato por mensaje. Aproximación hasta tener el tokenizer real (F1.5). */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4) + 4;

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
 * - si no cabe todo, se descartan los mensajes más antiguos;
 * - el último mensaje del usuario siempre se incluye;
 * - una respuesta del modelo que se repitió igual se omite junto con su pregunta (si no, el modelo la copia sin parar,
 *   visto el 2026-11-30: «¿Qué te gustaría que le pregunte?»);
 * - con internet solo va el turno anterior: lo demás distraía a un modelo pequeño al resumir los resultados.
 * El compactado con LFM3 (resumir en vez de descartar) llega con el motor real.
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

export function buildContext(messages: Message[], opts: ContextOptions): ProviderMessage[] {
  const reserve = opts.reserveTokens ?? Math.min(2048, Math.floor(opts.contextTokens / 4));
  const budget = Math.max(0, opts.contextTokens - reserve);
  const usable = relevant(messages.filter((m) => m.status !== 'error' && !(m.role === 'assistant' && !m.content.trim())));
  const out: ProviderMessage[] = [];
  let used = 0;
  for (let i = usable.length - 1; i >= 0; i--) {
    const m = usable[i]!;
    // Los resultados de internet solo acompañan a su propia pregunta: en turnos siguientes el modelo los citaba sin venir a cuento.
    const raw = i < usable.length - 1 && m.web?.context ? m.content : modelText(m);
    const content = m.role === 'assistant' && opts.hide ? opts.hide(raw) : raw;
    const cost = estimateTokens(content);
    const isLast = out.length === 0;
    if (!isLast && used + cost > budget) break;
    out.push({ role: m.role, content });
    used += cost;
  }
  return out.reverse();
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
