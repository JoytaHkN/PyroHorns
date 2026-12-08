/**
 * P96 — la app aprende de lo que el usuario dice (decidido el 2026-12-05: diario solo de órdenes, memoria de ejemplos que pregunta
 * la primera vez). Puro: sin teléfono ni base; el motor lo usa.
 *
 * A1 «diario de órdenes»: se calcula de las conversaciones guardadas (cada orden y qué pasó), sin tabla aparte.
 * A2 «memoria de ejemplos»: si una orden no se entendió y la siguiente, dicha en poco tiempo, sí, se guarda el par. La próxima vez
 * que diga algo parecido a lo que no se entendió, se pregunta «¿Querías decir…?» y, si confirma, se aplica sola desde entonces.
 */
import type { Conversation, LearnedPhrase, Message } from '@/types/chat';

/** Tiempo máximo entre la orden fallida y la buena para aprender el par. */
export const LEARN_WINDOW_MS = 45_000;
/** Parecido mínimo (0–1) para usar lo aprendido. */
export const RECALL_MIN = 0.75;
/** Parecido mínimo entre la frase fallida y la buena: una pregunta cualquiera seguida de una orden no es un par. */
export const PAIR_MIN = 0.3;

const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const words = (s: string) => fold(s).split(' ').filter((w) => w.length > 1);

/** Parecido entre dos frases: palabras en común (Dice), tolerando una letra distinta en palabras largas. */
export function likeness(a: string, b: string): number {
  const wa = words(a);
  const wb = words(b);
  if (!wa.length || !wb.length) return 0;
  const close = (x: string, y: string) => x === y || (x.length >= 5 && y.length >= 5 && x.slice(0, -1) === y.slice(0, -1));
  let hits = 0;
  const used = new Set<number>();
  for (const x of wa) {
    const j = wb.findIndex((y, k) => !used.has(k) && close(x, y));
    if (j >= 0) {
      used.add(j);
      hits++;
    }
  }
  return (2 * hits) / (wa.length + wb.length);
}

/** ¿Lo que dice ahora se parece a algo aprendido? El más parecido, si pasa el mínimo. */
export function recall(text: string, learned: LearnedPhrase[]): LearnedPhrase | null {
  let best: LearnedPhrase | null = null;
  let score = 0;
  for (const l of learned) {
    const s = likeness(text, l.heard);
    if (s > score) {
      score = s;
      best = l;
    }
  }
  return best && score >= RECALL_MIN ? best : null;
}

/** ¿No hizo nada útil? Sin acciones, o todas deshechas, con error o descartadas. */
export function orderFailed(reply: Message | undefined): boolean {
  const calls = (reply?.toolCalls ?? []).filter((c) => c.name !== 'herramienta');
  if (!calls.length) return true;
  return calls.every((c) => c.status === 'undone' || c.status === 'error' || c.status === 'dismissed');
}

/** ¿Era una orden? Llevaba las instrucciones del asistente o la app respondió con una acción. */
export const isOrder = (user: Message, reply: Message | undefined) => (!!user.assist && !user.assist.startsWith('[Resultado de herramienta]')) || !!reply?.toolCalls?.some((c) => c.name !== 'herramienta');

/** ¿Esta orden salió bien? Alguna acción hecha (o pendiente de un toque) y no deshecha. */
export function orderWorked(reply: Message | undefined): boolean {
  return (reply?.toolCalls ?? []).some((c) => c.name !== 'herramienta' && (c.status === 'done' || c.status === 'pending' || c.status === 'choose'));
}

/**
 * A2: tras una orden que salió bien, mira la anterior del mismo chat. Si falló y fue hace poco, devuelve el par para aprender.
 * No aprende pares iguales ni frases de una palabra.
 */
export function pairToLearn(messages: Message[], userIndex: number): { heard: string; meant: string } | null {
  const now = messages[userIndex];
  if (!now || now.role !== 'user' || !orderWorked(messages[userIndex + 1])) return null;
  for (let i = userIndex - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role !== 'user') continue;
    if (now.createdAt - m.createdAt > LEARN_WINDOW_MS) return null;
    if (!orderFailed(messages[i + 1])) return null;
    if (words(m.content).length < 2 || fold(m.content) === fold(now.content)) return null;
    if (likeness(m.content, now.content) < PAIR_MIN) return null;
    return { heard: m.content.trim(), meant: now.content.trim() };
  }
  return null;
}

/** A1: el diario de órdenes de todas las conversaciones (solo órdenes; nada se guarda aparte). */
export interface OrderEntry {
  at: number;
  text: string;
  outcome: 'ok' | 'fallo' | 'deshecha';
}

export function orderLog(conversations: Conversation[]): OrderEntry[] {
  const out: OrderEntry[] = [];
  for (const c of conversations) {
    // Órdenes no entendidas que el usuario repitió de otra forma (y esa sí funcionó): también son órdenes, fallidas.
    const rephrased = new Set<string>();
    c.messages.forEach((m, i) => {
      if (m.role !== 'user') return;
      const p = pairToLearn(c.messages, i);
      if (p) rephrased.add(p.heard);
    });
    c.messages.forEach((m, i) => {
      const reply = c.messages[i + 1];
      if (m.role !== 'user') return;
      if (!isOrder(m, reply) && !rephrased.has(m.content.trim())) return;
      const undone = (reply?.toolCalls ?? []).some((t) => t.status === 'undone');
      out.push({ at: m.createdAt, text: m.content, outcome: undone ? 'deshecha' : orderWorked(reply) ? 'ok' : 'fallo' });
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** A4: cifras de una semana. */
export interface WeekStats {
  orders: number;
  /** % de órdenes que salieron bien a la primera. */
  okPct: number;
  undone: number;
  failed: number;
  /** Media de tiempo hasta la primera palabra (s) y de tokens por segundo, de las respuestas del modelo. */
  ttftS: number | null;
  tokPerSec: number | null;
  thumbsDown: number;
}

const WEEK = 7 * 86_400_000;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function weekStats(conversations: Conversation[], from: number, to: number): WeekStats {
  const log = orderLog(conversations).filter((e) => e.at >= from && e.at < to);
  const replies = conversations.flatMap((c) => c.messages).filter((m) => m.role === 'assistant' && m.createdAt >= from && m.createdAt < to);
  const usages = replies.map((m) => m.usage).filter((u): u is NonNullable<Message['usage']> => !!u);
  const ok = log.filter((e) => e.outcome === 'ok').length;
  const round1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
  return {
    orders: log.length,
    okPct: log.length ? Math.round((100 * ok) / log.length) : 0,
    undone: log.filter((e) => e.outcome === 'deshecha').length,
    failed: log.filter((e) => e.outcome === 'fallo').length,
    ttftS: round1(mean(usages.map((u) => u.ttftMs / 1000))),
    tokPerSec: round1(mean(usages.map((u) => u.tokPerSec).filter((x) => x > 0))),
    thumbsDown: replies.filter((m) => m.feedback === 'down').length,
  };
}

/** A4: esta semana y la anterior. */
export function weeklyReport(conversations: Conversation[], now: number): { now: WeekStats; before: WeekStats } {
  return { now: weekStats(conversations, now - WEEK, now + 1), before: weekStats(conversations, now - 2 * WEEK, now - WEEK) };
}

/** A5: ajustes que la app propone (el usuario acepta; decisión 3-b del 2026-12-05). */
export type Suggestion = { id: 'deepOff' | 'autoModel' | 'review' | 'export'; text: string };

export function suggestions(r: { now: WeekStats; before: WeekStats }, opts: { deep: boolean; manualModel: boolean; unconfirmed: number }): Suggestion[] {
  const out: Suggestion[] = [];
  const n = r.now;
  if (n.tokPerSec !== null && n.tokPerSec < 6 && opts.manualModel)
    out.push({ id: 'autoModel', text: `Va a ${n.tokPerSec} tok/s: volver al modelo de cada modo (más ligero) respondería más rápido.` });
  if (n.ttftS !== null && n.ttftS > 10 && opts.deep)
    out.push({ id: 'deepOff', text: `Tarda ${n.ttftS} s en empezar a responder: apagar Profundo lo acorta.` });
  if (opts.unconfirmed > 0) out.push({ id: 'review', text: `Hay ${opts.unconfirmed} forma(s) de decir aprendidas sin confirmar: revísalas abajo.` });
  if (n.orders >= 10 && n.okPct < 80)
    out.push({ id: 'export', text: `Solo ${n.okPct} % de las órdenes salieron a la primera: exporta el diario para reentrenar el modelo (P95-b).` });
  return out;
}
