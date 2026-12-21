/**
 * Búsqueda unificada (fase 4c, pedido el 2026-12-21): «busca en todo la reunión de Ana» mira notas, tareas, agenda propia y
 * conversaciones a la vez, sin modelo y sin enviar nada fuera. Solo lee. Lógica pura.
 */
import type { AgendaEvent, AgendaItem } from '@/types/chat';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = '(?:(?:oye|hey|por favor|y) )*';

const RULES: RegExp[] = [
  new RegExp(`^${LEAD}(?:busca|buscame|buscar|encuentra|encuentrame)(?: algo)? en (?:todo|todas mis cosas|todo lo mio|mis cosas|todas partes|todos lados)(?: (?:sobre|de|acerca de|del|que (?:diga|hable|mencione)))? (.+)$`),
  new RegExp(`^${LEAD}(?:busca|buscame|buscar|encuentra|encuentrame) (.+) en (?:todo|todas mis cosas|todo lo mio|mis cosas|todas partes|todos lados)$`),
  new RegExp(`^${LEAD}donde (?:apunte|anote|hable|escribi|dije|guarde|mencione|puse) (?:algo )?(?:sobre|de|acerca de|del) (.+)$`),
];

/** Lo que se busca, o null si la frase es otra cosa. */
export function totalQuery(text: string): string | null {
  const t = fold(text);
  for (const rule of RULES) {
    const m = rule.exec(t);
    if (m?.[1]) return m[1].replace(/^(?:el|la|los|las|un|una)\s+/, '').trim() || null;
  }
  return null;
}

export interface Conv {
  id: string;
  title: string;
  messages: { role: string; content: string }[];
}

export interface Sources {
  items: AgendaItem[];
  events: AgendaEvent[];
  conversations: Conv[];
}

const words = (q: string) => fold(q).split(' ').filter((w) => w.length > 2);
const matches = (text: string, ws: string[]) => {
  const f = fold(text);
  return ws.length > 0 && ws.every((w) => f.includes(w));
};
const snippet = (text: string, ws: string[]) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  const at = fold(flat).indexOf(ws[0] ?? '');
  const from = Math.max(0, at - 30);
  return `${from > 0 ? '…' : ''}${flat.slice(from, from + 90)}${flat.length > from + 90 ? '…' : ''}`;
};

export function searchTotal(query: string, s: Sources, limit = 4): string {
  const ws = words(query);
  if (!ws.length) return '¿Qué quieres buscar?';
  const notes = s.items.filter((i) => i.kind === 'note' && matches(`${i.title ?? ''} ${i.text}`, ws));
  const tasks = s.items.filter((i) => i.kind === 'task' && matches(i.text, ws));
  const events = s.events.filter((e) => matches(`${e.title} ${e.notes ?? ''}`, ws));
  const convs = s.conversations.filter((c) => matches(c.title, ws) || c.messages.some((m) => matches(m.content, ws)));
  const out: string[] = [];
  const block = (label: string, lines: string[], total: number) => {
    if (!total) return;
    out.push(`${label} (${total}):`, ...lines.slice(0, limit).map((l) => `- ${l}`), ...(total > limit ? [`  …y ${total - limit} más`] : []));
  };
  block('Notas', notes.map((n) => `${n.title || snippet(n.text, ws)}`), notes.length);
  block('Tareas', tasks.map((t) => `${t.done ? '✓ ' : ''}${t.text}`), tasks.length);
  block('Agenda', events.map((e) => `${e.title} · ${new Date(e.start).toLocaleDateString('es')}`), events.length);
  block(
    'Conversaciones',
    convs.map((c) => `${c.title}: ${snippet(c.messages.find((m) => matches(m.content, ws))?.content ?? c.title, ws)}`),
    convs.length,
  );
  return out.length ? `Encontré «${query}» en:\n${out.join('\n')}` : `No encontré «${query}» en tus notas, tareas, agenda ni conversaciones.`;
}
