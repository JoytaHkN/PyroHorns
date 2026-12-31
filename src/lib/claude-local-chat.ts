/**
 * Spec 002, corrección B: Claude Code como modelo del chat general, con la suscripción del usuario (Cuenta 1 o 2). Puro: la orden que se
 * corre en Debian, cómo se lee su salida (`--output-format stream-json`, con los pedazos de `--include-partial-messages`) y cómo se
 * explica un fallo. El proceso lo lleva `claude-local.ts`.
 *
 * Por defecto solo responde: `--tools ''` deja a Claude Code sin herramientas (no lee, no escribe, no ejecuta) y `--strict-mcp-config`
 * sin los servidores MCP que tenga configurados. Excepción (P026, decidida el 2026-12-31): si en ESE mensaje el usuario encendió el
 * globo de búsqueda web del chat general (`webSearch`), recibe únicamente `WebSearch` y `WebFetch` (preaprobadas con `--allowedTools`
 * para que el modo `-p` no las bloquee esperando un permiso interactivo), siguiendo sin MCP y sin Bash/Read/Edit/Write.
 * Corre en una carpeta propia y vacía, para no cargar el CLAUDE.md de ningún proyecto.
 */
import { limitFromText } from './smo/agent-relief';
import { SLOT_LABEL, slotPrefix, type Slot } from './cuentas-dobles';
import { modelFlag } from './workshop';

/** Carpeta de trabajo del chat general (dentro de Debian): sus conversaciones quedan en el historial que comparten las dos cuentas. */
export const CLAUDE_CHAT_DIR = '/root/.pyrohorns/chat-claude';
/** Tope del prompt del sistema en la orden (un argumento de Linux no pasa de 128 KB). */
export const CLAUDE_SYSTEM_MAX = 60_000;

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export interface ClaudeChatTurn {
  slot: Slot;
  /** Alias de la CLI (`sonnet`, `opus`…); '' = el de su plan. */
  model: string;
  /** Conversación de Claude Code de este chat (para retomarla). */
  sessionId?: string | undefined;
  /** Las instrucciones del chat general (se suman a las de Claude Code). */
  system?: string | undefined;
  /** Interruptor Profundo: más esfuerzo de razonamiento. */
  deep?: boolean;
  /** Globo de búsqueda web encendido en este mensaje: habilita SOLO WebSearch y WebFetch. */
  webSearch?: boolean;
}

/** La orden de un turno: recibe el mensaje por la entrada (stream-json). Sin herramientas salvo WebSearch/WebFetch con el globo encendido. */
export function claudeChatScript(t: ClaudeChatTurn): string {
  const system = (t.system ?? '').trim().slice(0, CLAUDE_SYSTEM_MAX);
  const flags = [
    '-p --input-format stream-json --output-format stream-json --verbose --include-partial-messages',
    t.webSearch ? '--tools WebSearch,WebFetch' : "--tools ''",
    '--strict-mcp-config',
    t.webSearch ? '--allowedTools WebSearch,WebFetch' : '',
    t.model ? modelFlag(t.model) : '',
    t.deep ? '--effort high' : '',
    t.sessionId && /^[\w-]+$/.test(t.sessionId) ? `--resume ${t.sessionId}` : '',
    system ? `--append-system-prompt ${quote(system)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `${slotPrefix('claude', t.slot)}mkdir -p ${CLAUDE_CHAT_DIR} && cd ${CLAUDE_CHAT_DIR} && exec claude ${flags}`;
}

/** Lo que se escribe en su entrada: el mensaje del usuario. */
export const claudeChatInput = (text: string): string => JSON.stringify({ type: 'user', message: { role: 'user', content: text } });

export type ClaudeChatLine =
  | { kind: 'init'; sessionId: string }
  | { kind: 'delta'; text: string }
  | { kind: 'thinking'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'result'; ok: boolean; text: string; sessionId?: string };

/** Una línea de su salida; lo que no se entiende (o no se muestra) devuelve null. */
export function parseClaudeChatLine(line: string): ClaudeChatLine | null {
  let m: {
    type?: string;
    subtype?: string;
    session_id?: string;
    parent_tool_use_id?: string | null;
    event?: { type?: string; delta?: { type?: string; text?: string; thinking?: string } };
    message?: { content?: { type?: string; text?: string }[] };
    is_error?: boolean;
    result?: unknown;
  };
  try {
    m = JSON.parse(line) as typeof m;
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  if (m.type === 'system' && m.subtype === 'init' && typeof m.session_id === 'string') return { kind: 'init', sessionId: m.session_id };
  if (m.parent_tool_use_id) return null;
  if (m.type === 'stream_event' && m.event?.type === 'content_block_delta') {
    const d = m.event.delta;
    if (d?.type === 'text_delta' && d.text) return { kind: 'delta', text: d.text };
    if (d?.type === 'thinking_delta' && d.thinking) return { kind: 'thinking', text: d.thinking };
    return null;
  }
  if (m.type === 'assistant') {
    const text = (Array.isArray(m.message?.content) ? m.message.content : [])
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('');
    return text ? { kind: 'assistant', text } : null;
  }
  if (m.type === 'result') {
    const text = typeof m.result === 'string' ? m.result : '';
    return { kind: 'result', ok: !m.is_error && (m.subtype === undefined || m.subtype === 'success'), text, ...(m.session_id ? { sessionId: m.session_id } : {}) };
  }
  return null;
}

/** Sin sesión, sesión vencida o una clave que no sirve: lo que dice la CLI en esos casos. */
const AUTH_TEXT = /please run \/login|not logged in|invalid api key|oauth token (?:has )?expired|authentication[_ ]error|\b401\b/i;
/** Retomar una conversación que ya no existe (se borró el historial). */
const NO_SESSION_TEXT = /no conversation found|session .* not found|could not find (?:a )?(?:session|conversation)/i;

export const claudeMissingSession = (text: string): boolean => NO_SESSION_TEXT.test(text);

/** Un fallo de Claude Code, en palabras del chat: qué cuenta y qué hacer. */
export function claudeChatProblem(text: string, slot: Slot, now = Date.now()): string {
  const cuenta = SLOT_LABEL[slot];
  if (AUTH_TEXT.test(text)) return `La ${cuenta} de Claude Code no tiene sesión (o venció). Entra en Perfil → Inicio de sesión → Claude Code (${cuenta}) y vuelve a enviar; o elige la otra cuenta al escoger Claude Code.`;
  const hit = limitFromText(text, now);
  if (hit && hit.kind !== 'rate') return `La ${cuenta} de Claude Code llegó a su límite de uso. ${text.trim().slice(0, 200)} Puedes elegir la otra cuenta al escoger Claude Code, u otro modelo.`.replace(/\s+/g, ' ');
  const clean = text.trim().slice(0, 400);
  return clean ? `Claude Code (${cuenta}) no pudo responder: ${clean}` : `Claude Code (${cuenta}) no pudo responder.`;
}

/**
 * El mensaje del primer turno: si la conversación empezó con otro modelo, Claude Code no la conoce; se le da lo anterior (recortado
 * desde el principio) y la pregunta. Con conversación propia, solo la pregunta.
 */
export function claudeFirstPrompt(messages: readonly { role: string; content: string }[], max = 12_000): string {
  const turns = messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim());
  const lastUser = [...turns].reverse().find((m) => m.role === 'user');
  if (!lastUser) return '';
  const before = turns.slice(0, turns.lastIndexOf(lastUser));
  if (!before.length) return lastUser.content;
  let history = before.map((m) => `${m.role === 'user' ? 'Usuario' : 'Asistente'}: ${m.content.trim()}`).join('\n\n');
  if (history.length > max) history = `…${history.slice(history.length - max)}`;
  return `Conversación hasta ahora (para que tengas el contexto):\n\n${history}\n\nMensaje nuevo del usuario:\n${lastUser.content}`;
}
