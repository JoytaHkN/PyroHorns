/**
 * Limpieza de las respuestas duplicadas que dejó el fallo de OpenCode (corregido en `partKey`, `lib/local-agents.ts`): el texto final
 * de cada parte llegaba con otra clave que sus trocitos, así que el Taller lo pintaba en una burbuja más y el chat normal lo volvía a
 * agregar al mensaje. Puro y conservador: solo toca lo que es EXACTAMENTE el mismo texto repetido (salvo los espacios del final) y,
 * en el chat normal, solo respuestas de los modelos locales de OpenCode. Lo demás no se mueve.
 */
import type { Conversation, Message } from '@/types/chat';
import type { AgentItem } from './agent-chat';
import { OPENCODE_PREFIX } from './local-agents';
import type { TallerConv } from './taller-conversaciones';

/** Taller: dos burbujas seguidas con el mismo texto; con menos letras que esto no se tocan. */
const MIN_ITEM = 8;
/** Chat normal: largo mínimo de la parte repetida (sin los espacios del final). */
const MIN_PART = 6;
/** Un texto más largo que esto no se revisa: nunca salió así de OpenCode y la búsqueda se haría pesada. */
const MAX_TEXT = 100_000;
/** Tope de trabajo de la búsqueda (caracteres comparados): un modelo atascado repitiendo una frase no debe colgar el arranque. */
const WORK = 20_000_000;

const letters = (s: string): number => (s.match(/\p{L}/gu) ?? []).length;

/**
 * Taller: si una burbuja de texto (o de razonamiento) repite al pie de la letra la anterior, sobra. Se conserva la primera. Las que
 * tienen una herramienta, una nota o un mensaje del usuario en medio no se tocan. Devuelve la misma lista si no había nada.
 */
export function dedupeItems(items: readonly AgentItem[]): AgentItem[] {
  const out: AgentItem[] = [];
  for (const x of items) {
    const prev = out[out.length - 1];
    if (prev && (x.kind === 'text' || x.kind === 'thinking') && prev.kind === x.kind) {
      const text = x.text.trim();
      if (text.length >= MIN_ITEM && text === prev.text.trim()) continue;
    }
    out.push(x);
  }
  return out.length === items.length ? (items as AgentItem[]) : out;
}

/**
 * Chat normal: la respuesta quedó como cada parte dos veces seguidas («PP», o «P1P1P2P2» si el agente habló antes y después de usar
 * una herramienta). Devuelve el texto con cada parte una sola vez, o null si no es así (entonces no se toca). La segunda copia puede
 * venir sin los espacios o saltos de línea del final de la primera (el servidor los recorta): queda la primera, con los suyos.
 * Nunca falla ni se queda pensando: con un texto raro o enorme devuelve null.
 */
export function undouble(text: string): string | null {
  const n = text.length;
  if (n < 2 * MIN_PART || n > MAX_TEXT) return null;
  try {
    let work = WORK;
    const dead = new Set<number>();
    /** Primeras copias que cubren el texto desde `j` hasta el final, o null si desde ahí no se puede. */
    const walk = (j: number): string[] | null => {
      if (j === n) return [];
      if (dead.has(j)) return null;
      const head = text.slice(j, j + MIN_PART);
      for (let at = text.indexOf(head, j + MIN_PART); at !== -1; at = text.indexOf(head, at + 1)) {
        let end = at;
        while (end > j && /\s/.test(text[end - 1]!)) end--;
        work -= 64 + (end - j);
        if (work < 0) return null;
        if (end - j < MIN_PART) continue;
        const second = text.slice(j, end);
        if (!text.startsWith(second, at) || letters(second) < 3) continue;
        // La segunda copia trae los mismos espacios del final que la primera, o ninguno.
        const after = at + second.length;
        const tail = text.slice(end, at);
        for (const next of tail && text.startsWith(tail, after) ? [after + tail.length, after] : [after]) {
          const rest = walk(next);
          if (rest) return [text.slice(j, at), ...rest];
          if (work < 0) return null;
        }
      }
      dead.add(j);
      return null;
    };
    const parts = walk(0);
    return parts ? parts.join('') : null;
  } catch {
    return null;
  }
}

/** Los mensajes de OpenCode con la respuesta repetida, ya arreglados (`fixed`, para escribirlos). Sin cambios devuelve la misma lista. */
export function cleanMessages(messages: Message[]): { messages: Message[]; fixed: Message[] } {
  const fixed: Message[] = [];
  const out = messages.map((m) => {
    if (m.role !== 'assistant' || !m.modelId?.startsWith(OPENCODE_PREFIX) || m.status === 'thinking' || m.status === 'streaming') return m;
    const once = undouble(m.content);
    if (once === null) return m;
    const next: Message = { ...m, content: once };
    fixed.push(next);
    return next;
  });
  return { messages: fixed.length ? out : messages, fixed };
}

/** Lo mismo para todo el historial del chat normal: devuelve las conversaciones y los mensajes que cambiaron. */
export function cleanConversations(conversations: Conversation[]): { conversations: Conversation[]; fixed: Message[] } {
  const fixed: Message[] = [];
  const out = conversations.map((c) => {
    const r = cleanMessages(c.messages);
    if (!r.fixed.length) return c;
    fixed.push(...r.fixed);
    return { ...c, messages: r.messages };
  });
  return { conversations: fixed.length ? out : conversations, fixed };
}

/** Conversaciones guardadas del Taller: quita las burbujas repetidas de cada una. Sin cambios devuelve la misma lista. */
export function cleanTallerList(list: TallerConv[]): TallerConv[] {
  let changed = false;
  const out = list.map((c) => {
    if (!c || !Array.isArray(c.items)) return c;
    const items = dedupeItems(c.items);
    if (items === c.items) return c;
    changed = true;
    return { ...c, items };
  });
  return changed ? out : list;
}

/**
 * `migrate` del almacén de conversaciones del Taller: de la versión 1 (con el fallo) a la 2 se limpian las burbujas repetidas.
 * Nunca falla: si lo guardado no tiene la forma esperada, se devuelve tal cual (un error aquí dejaría el almacén vacío).
 */
export function migrateConvs(persisted: unknown, version: number): unknown {
  try {
    if (version >= 2 || !persisted || typeof persisted !== 'object') return persisted;
    const p = persisted as { list?: unknown };
    if (!Array.isArray(p.list)) return persisted;
    return { ...p, list: cleanTallerList(p.list as TallerConv[]) };
  } catch {
    return persisted;
  }
}
