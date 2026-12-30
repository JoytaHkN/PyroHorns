/**
 * «Taller», chat con Claude Code: convierte lo que emite `claude -p --output-format stream-json` en burbujas y tarjetas, y arma lo
 * que se le responde. Puro. Formas comprobadas con la CLI el 2026-12-08 (mensajes, `can_use_tool` y `control_response`).
 */
import { modelFlag, tallerInstruction, type Access, type WorkshopOptions } from './workshop';

export type AgentItem =
  | { kind: 'user'; id: string; text: string; at?: number }
  | { kind: 'text'; id: string; text: string; at?: number }
  | { kind: 'thinking'; id: string; text: string }
  | { kind: 'tool'; id: string; name: string; detail: string; status: 'running' | 'ask' | 'done' | 'error' | 'denied'; output?: string; requestId?: string; input?: unknown; steps?: string[] }
  | { kind: 'note'; id: string; text: string };

export interface AgentState {
  items: AgentItem[];
  busy: boolean;
  sessionId?: string;
}

export const emptyAgent: AgentState = { items: [], busy: false };

const MODE: Record<Access, string> = { plan: 'plan', ask: 'default', edits: 'acceptEdits', full: 'bypassPermissions' };
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Lo que se ejecuta en Debian: una conversación que recibe mensajes por la entrada y puede pedir permiso. */
export function agentScript(path: string, o: WorkshopOptions, sessionId?: string, env = ''): string {
  const flags = [
    '-p --input-format stream-json --output-format stream-json --verbose --permission-prompt-tool stdio',
    `--permission-mode ${MODE[o.access]}`,
    o.model ? modelFlag(o.model) : '',
    o.effort ? `--effort ${o.effort}` : '',
    sessionId && /^[\w-]+$/.test(sessionId) ? `--resume ${sessionId}` : '',
    // «Prompt del sistema» y la guía de PyroHorns (preguntas con opciones, maqueta): se suman al de Claude Code (no lo reemplazan).
    `--append-system-prompt ${quote(tallerInstruction(o))}`,
  ].filter(Boolean).join(' ');
  return `${env}cd ${quote(path)} && ${o.access === 'full' ? 'IS_SANDBOX=1 ' : ''}exec claude ${flags}`;
}

export const userLine = (text: string) => JSON.stringify({ type: 'user', message: { role: 'user', content: text } });

export const permissionLine = (requestId: string, allow: boolean, input: unknown) =>
  JSON.stringify({
    type: 'control_response',
    response: { subtype: 'success', request_id: requestId, response: allow ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: 'El usuario no lo permitió.' } },
  });

/** Una línea legible de lo que pide una herramienta. */
export function toolDetail(input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>;
  const first = ['command', 'cmd', 'file_path', 'filePath', 'path', 'pattern', 'url', 'query', 'plan', 'description', 'prompt'].map((k) => i[k]).find((v) => typeof v === 'string') as string | undefined;
  const text = first ?? JSON.stringify(i);
  return text.length > 600 ? `${text.slice(0, 600)}…` : text;
}

interface Block {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
}

const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.map((c: Block) => c.text ?? '').join('') : '';

/** Aplica una línea de la salida. Lo que no se reconoce no cambia nada. */
export function applyLine(state: AgentState, line: string): AgentState {
  let m: { parent_tool_use_id?: string | null; type?: string; subtype?: string; session_id?: string; request_id?: string; message?: { content?: Block[] }; request?: { subtype?: string; tool_name?: string; tool_use_id?: string; input?: unknown }; is_error?: boolean; result?: string };
  try {
    m = JSON.parse(line) as typeof m;
  } catch {
    return state;
  }
  const add = (items: AgentItem[], item: AgentItem) => [...items, item];
  const patch = (items: AgentItem[], id: string, change: Partial<Extract<AgentItem, { kind: 'tool' }>>) =>
    items.map((x) => (x.kind === 'tool' && x.id === id ? { ...x, ...change } : x));
  const n = () => `n${state.items.length}`;

  if (m.type === 'system' && m.subtype === 'init') return { ...state, sessionId: m.session_id };
  // Lo que hace un subagente se anota en su tarjeta: mezclado con la conversación no se entendía quién hablaba.
  if (m.parent_tool_use_id && (m.type === 'assistant' || m.type === 'user')) {
    const steps = (Array.isArray(m.message?.content) ? m.message.content : [])
      .filter((b) => b.type === 'tool_use')
      .map((b) => `${b.name ?? 'herramienta'} · ${toolDetail(b.input).split('\n')[0]!.slice(0, 120)}`);
    if (!steps.length) return state;
    const items = state.items.map((x) => (x.kind === 'tool' && x.id === m.parent_tool_use_id ? { ...x, steps: [...(x.steps ?? []), ...steps].slice(-30) } : x));
    return { ...state, items };
  }
  if (m.type === 'assistant' || m.type === 'user') {
    let items = state.items;
    for (const b of Array.isArray(m.message?.content) ? m.message.content : []) {
      if (b.type === 'text' && m.type === 'assistant' && b.text?.trim()) items = add(items, { kind: 'text', id: `n${items.length}`, text: b.text });
      if (b.type === 'tool_use' && b.id) items = add(items, { kind: 'tool', id: b.id, name: b.name ?? 'herramienta', detail: toolDetail(b.input), status: 'running' });
      if (b.type === 'tool_result' && b.tool_use_id) {
        const old = items.find((x) => x.kind === 'tool' && x.id === b.tool_use_id);
        const status = old?.kind === 'tool' && old.status === 'denied' ? 'denied' : b.is_error ? 'error' : 'done';
        items = patch(items, b.tool_use_id, { status, output: textOf(b.content).slice(0, 8000) });
      }
    }
    return { ...state, items };
  }
  if (m.type === 'control_request' && m.request?.subtype === 'can_use_tool' && m.request_id) {
    const id = m.request.tool_use_id ?? m.request_id;
    const change = { status: 'ask' as const, requestId: m.request_id, input: m.request.input };
    const known = state.items.some((x) => x.kind === 'tool' && x.id === id);
    const items = known
      ? patch(state.items, id, change)
      : add(state.items, { kind: 'tool', id, name: m.request.tool_name ?? 'herramienta', detail: toolDetail(m.request.input), ...change });
    return { ...state, items };
  }
  if (m.type === 'result') {
    const items = m.is_error ? add(state.items, { kind: 'note', id: n(), text: m.result || 'Terminó con un error.' }) : state.items;
    return { ...state, items, busy: false, sessionId: m.session_id ?? state.sessionId };
  }
  return state;
}
