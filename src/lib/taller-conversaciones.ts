/**
 * Conversaciones del Taller (bloque C del plan unificado): «Nueva conversación» archiva la actual en vez de borrarla.
 * Todo puro: el almacén persistente (store/taller-conversaciones.ts) solo aplica estas funciones.
 */
import type { AgentItem } from './agent-chat';

export type ConvAgent = 'claude' | 'codex' | 'opencode' | 'agy' | 'cloud' | 'local';

/** Ids con los que cada CLI retoma su hilo. Nube (API) no necesita: su historial se rehace de `items`. */
export interface SessionIds {
  claude?: string;
  codex?: string;
  opencode?: string;
  agy?: string;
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
/** Máximo de conversaciones en vivo a la vez por proyecto (decidido el 2026-12-20). */
export const MAX_SLOTS = 3;
/**
 * Conversaciones en paralelo APAGADAS (2026-12-20, pedido del usuario): se mezclaban al trabajar a la vez y no se encontró la causa sin el teléfono.
 * Con `false` el Taller trabaja con una sola conversación en vivo; las guardadas siguen en «Conversaciones». Para reactivarlas hace falta reproducir el fallo.
 */
export const PARALLEL = false;
/** Clave del chat en vivo: la conversación 1 conserva la ruta del proyecto (así nada de lo guardado cambia); la 2 y la 3 añaden un sufijo. */
export const slotKey = (path: string, slot: number): string => (slot <= 1 ? path : `${path}::c${Math.min(slot, MAX_SLOTS)}`);
export const projectOf = (key: string): string => key.replace(/::c[23]$/, '');
export const slotOf = (key: string): number => Number(/::c([23])$/.exec(key)?.[1] ?? 1);
/** Conversaciones en vivo de un proyecto (siempre incluye la 1), ordenadas. */
export const slotsOf = (keys: string[], path: string): number[] =>
  [...new Set([1, ...keys.filter((k) => projectOf(k) === path).map(slotOf)])].sort((a, b) => a - b);
/** Primer hueco libre para abrir otra conversación en paralelo; 0 si ya están las 3. */
export const freeSlot = (open: number[]): number => [2, 3].find((n) => !open.includes(n)) ?? 0;

/**
 * Regla «solo una edita a la vez» (decidida el 2026-12-20): si otra conversación del mismo proyecto ya trabaja con un acceso que
 * puede cambiar archivos, esta queda en «Solo plan». `turns`: clave → acceso con que corre el turno de cada conversación.
 */
export function grantAccess(turns: [string, string][], key: string, wanted: string): string {
  if (wanted === 'plan') return 'plan';
  const project = projectOf(key);
  return turns.some(([k, a]) => k !== key && projectOf(k) === project && a !== 'plan') ? 'plan' : wanted;
}

export function saveInto(
  list: TallerConv[],
  active: Record<string, string>,
  path: string,
  agent: ConvAgent,
  items: AgentItem[],
  sessionIds: SessionIds,
  now: number,
  makeId: () => string = newConvId,
  key: string = path,
): { list: TallerConv[]; active: Record<string, string> } {
  if (!items.some((x) => x.kind === 'user')) return { list, active };
  const trimmed = trimItems(items);
  const id = active[key];
  const current = id ? list.find((c) => c.id === id) : undefined;
  if (current) {
    const merged: SessionIds = { ...current.sessionIds, ...sessionIds };
    return { list: list.map((c) => (c.id === current.id ? { ...c, items: trimmed, sessionIds: merged, updatedAt: now } : c)), active };
  }
  const fresh: TallerConv = { id: makeId(), path, title: titleOf(items), agent, createdAt: now, updatedAt: now, items: trimmed, sessionIds, archived: false };
  return { list: [fresh, ...list], active: { ...active, [key]: fresh.id } };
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
