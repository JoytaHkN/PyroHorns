/**
 * Conversaciones del Taller (bloque C del plan unificado): «Nueva conversación» archiva la actual en vez de borrarla.
 * Todo puro: el almacén persistente (store/taller-conversaciones.ts) solo aplica estas funciones.
 */
import type { AgentItem } from './agent-chat';
import { splitAttachments } from './attachments';

export type ConvAgent = 'claude' | 'codex' | 'opencode' | 'agy' | 'dsh' | 'cloud' | 'local';

/** Ids con los que cada CLI retoma su hilo. Nube (API) no necesita: su historial se rehace de `items`. */
export interface SessionIds {
  claude?: string;
  codex?: string;
  opencode?: string;
  agy?: string;
  dsh?: string;
}

export interface TallerConv {
  id: string;
  path: string;
  title: string;
  agent: ConvAgent;
  createdAt: number;
  updatedAt: number;
  items: AgentItem[];
  sessionIds: SessionIds;
  archived: boolean;
}

export const MAX_OUTPUT = 2000;
export const MAX_ITEMS = 400;
const TITLE_MAX = 60;

/** Recorta lo que pesa (salidas de herramientas y entradas) y deja sin pendientes lo que quedó esperando. */
export function trimItems(items: AgentItem[]): AgentItem[] {
  return items.slice(-MAX_ITEMS).map((x) => {
    if (x.kind !== 'tool') return x;
    const { input: _input, requestId: _requestId, ...rest } = x;
    const status = x.status === 'running' ? 'done' : x.status === 'ask' ? 'denied' : x.status;
    const output = x.output && x.output.length > MAX_OUTPUT ? `${x.output.slice(0, MAX_OUTPUT)}\n… (recortado)` : x.output;
    return { ...rest, status, ...(output !== undefined ? { output } : {}) };
  });
}

/** Título: el primer mensaje del usuario, en una línea. */
export function titleOf(items: AgentItem[]): string {
  const first = items.find((x) => x.kind === 'user');
  const text = first && first.kind === 'user' ? first.text.replace(/\s+/g, ' ').trim() : '';
  if (!text) return 'Conversación sin título';
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
}

/** Última línea legible (para la lista). */
export function lastLine(items: AgentItem[]): string {
  for (let i = items.length - 1; i >= 0; i--) {
    const x = items[i]!;
    if ((x.kind === 'text' || x.kind === 'user') && x.text.trim()) return x.text.replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  return '';
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Busca en título y mensajes, sin distinguir mayúsculas ni tildes. Con menos de 2 letras devuelve todo. */
export function filterConvs(list: TallerConv[], query: string): TallerConv[] {
  const q = fold(query.trim());
  if (q.length < 2) return list;
  return list.filter((c) => fold(c.title).includes(q) || c.items.some((x) => (x.kind === 'text' || x.kind === 'user') && fold(x.text).includes(q)));
}

export const newConvId = () => `tc${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Guarda el estado vivo en la conversación activa del proyecto (o crea una). Sin mensajes no crea nada.
 * El agente que la creó no cambia aunque después se cambie de agente.
 */
export function saveInto(
  list: TallerConv[],
  active: Record<string, string>,
  path: string,
  agent: ConvAgent,
  items: AgentItem[],
  sessionIds: SessionIds,
  now: number,
  makeId: () => string = newConvId,
): { list: TallerConv[]; active: Record<string, string> } {
  if (!items.some((x) => x.kind === 'user')) return { list, active };
  const trimmed = trimItems(items);
  const id = active[path];
  const current = id ? list.find((c) => c.id === id) : undefined;
  if (current) {
    const merged: SessionIds = { ...current.sessionIds, ...sessionIds };
    return { list: list.map((c) => (c.id === current.id ? { ...c, items: trimmed, sessionIds: merged, updatedAt: now } : c)), active };
  }
  const fresh: TallerConv = { id: makeId(), path, title: titleOf(items), agent, createdAt: now, updatedAt: now, items: trimmed, sessionIds, archived: false };
  return { list: [fresh, ...list], active: { ...active, [path]: fresh.id } };
}

/** «Nueva conversación»: la actual queda guardada en la lista y el proyecto queda sin conversación activa. Nada se borra. */
export function detach(active: Record<string, string>, path: string): Record<string, string> {
  if (!(path in active)) return active;
  const { [path]: _gone, ...rest } = active;
  return rest;
}

/** Solo se elimina la elegida. */
export const removeConv = (list: TallerConv[], id: string): TallerConv[] => list.filter((c) => c.id !== id);

/** ¿Hay forma de retomar el hilo del CLI? Nube (API) y el Agente local siempre pueden: su historial se rehace de los mensajes. */
export function canResume(c: TallerConv): boolean {
  if (c.agent === 'cloud' || c.agent === 'local') return true;
  return Boolean(c.sessionIds[c.agent]);
}

/** Conversaciones de un proyecto, la más reciente primero. */
export const ofProject = (list: TallerConv[], path: string, archived: boolean): TallerConv[] =>
  list.filter((c) => c.path === path && c.archived === archived).sort((a, b) => b.updatedAt - a.updatedAt);

/** Qué pasa al tocar una conversación de la lista. */
export type OpenVerdict = 'already-open' | 'busy' | 'open-elsewhere' | 'open';

/**
 * ¿Se puede abrir esta conversación en el chat en vivo del proyecto? La que ya está abierta no cambia nada, así que se «abre» (se vuelve
 * al chat) aunque el agente esté trabajando; antes, tocarla con el agente ocupado decía «detenlo primero» sin haber nada que cambiar.
 * Cambiar a otra sí exige que el agente esté quieto (no se mezclan sus mensajes) y que no esté ya abierta en otro chat.
 */
export function openVerdict(o: { id: string; activeId: string | undefined; busy: boolean; openInOtherChat: boolean }): OpenVerdict {
  if (o.activeId === o.id) return 'already-open';
  if (o.busy) return 'busy';
  if (o.openInOtherChat) return 'open-elsewhere';
  return 'open';
}

/**
 * ¿Hay que mostrarla solo para leer? Cuando no se puede abrir en el chat (el agente trabaja o ya está abierta en otro chat) la lista ya
 * no avisa «detenlo primero» y deja ver y copiar su texto: leer no cambia nada, así que no necesita al agente quieto.
 */
export const readOnlyVerdict = (v: OpenVerdict): boolean => v === 'busy' || v === 'open-elsewhere';

/** Quién habla en el texto que se copia de una conversación. */
export interface Speakers {
  user: string;
  agent: string;
}

/** Nombre de un adjunto sin la ruta ni el número con que la app lo guardó. */
const attachedName = (file: string) => (file.split('/').pop() ?? file).replace(/^\d+-/, '');

/**
 * Texto plano de una conversación, para copiarla o compartirla: lo que dijo el usuario y lo que respondió el agente, en orden.
 * Deja fuera el razonamiento y las herramientas (son ruido y pueden ser enormes; cada tarjeta ofrece copiar lo suyo). Los adjuntos van
 * en una línea con sus nombres, sin el texto que la app leyó de ellos (ya no es el mensaje del usuario).
 */
export function conversationText(items: AgentItem[], who: Speakers): string {
  const parts: string[] = [];
  for (const x of items) {
    if (x.kind === 'user') {
      const { body, files } = splitAttachments(x.text);
      const lines = [body.trim(), files.length ? `Adjuntos: ${files.map(attachedName).join(', ')}` : ''].filter(Boolean);
      if (lines.length) parts.push(`${who.user}:\n${lines.join('\n')}`);
    } else if (x.kind === 'text') {
      if (x.text.trim()) parts.push(`${who.agent}:\n${x.text.trim()}`);
    } else if (x.kind === 'note') {
      if (x.text.trim()) parts.push(`(${x.text.trim()})`);
    }
  }
  return parts.join('\n\n');
}
