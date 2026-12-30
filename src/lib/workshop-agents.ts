/**
 * Taller con los cuatro agentes, sin terminal: lo que se puede probar sin el móvil.
 *
 * Codex habla `app-server`: JSON-RPC por líneas (un objeto por línea, sin `Content-Length`). Sus
 * avisos cuentan lo que hace el agente y sus peticiones piden permiso. Antigravity y OpenCode ya
 * tienen su lectura en `local-agents.ts`; aquí se traduce todo a los mismos elementos del chat.
 *
 * Formas tomadas de and-code (MIT) y de su documentación de Codex, 2026-12-15.
 */
import type { AgentItem } from './agent-chat';
import type { AgyLine, OpenCodeTool } from './local-agents';
import { toolDetail } from './agent-chat';

/** Un mensaje del protocolo de Codex: respuesta, aviso (sin id) o petición del servidor (con id y método). */
export interface CodexEnvelope {
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code?: number; message?: string };
}

export function codexEnvelope(line: string): CodexEnvelope | null {
  try {
    const value: unknown = JSON.parse(line);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as CodexEnvelope) : null;
  } catch {
    return null;
  }
}

export const codexRequest = (id: number, method: string, params: Record<string, unknown> = {}): string =>
  JSON.stringify({ jsonrpc: '2.0', id, method, params });

export const codexResult = (id: number | string, result: unknown): string => JSON.stringify({ jsonrpc: '2.0', id, result });

export const codexError = (id: number | string, code: number, message: string): string =>
  JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } });

/**
 * La respuesta de `account/read`: ¿falta asociar una cuenta? Sin cuenta, Codex no avisa al empezar el turno: reintenta 10 veces
 * (≈ 30 s) y termina con «401 Unauthorized» (comprobado con la 0.175 el 2026-12-28); `account/read` lo dice al instante. Solo cuenta
 * si el proveedor la exige (`requiresOpenaiAuth`): un modelo propio sin cuenta de OpenAI sigue funcionando.
 */
export function codexFaltaCuenta(result: unknown): boolean {
  const r = asObject(result);
  return !!r && r.account === null && r.requiresOpenaiAuth === true;
}

/** Lo que un agente produce, ya en la forma que pinta el chat del Taller. */
export type WorkshopEvent =
  | { kind: 'text'; text: string; id?: string; replace?: boolean }
  | { kind: 'thinking'; text: string }
  | { kind: 'tool'; id: string; name: string; detail: string; status: 'running' | 'done' | 'error'; output?: string }
  | { kind: 'note'; text: string }
  | { kind: 'idle' };

const asObject = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const textOf = (v: unknown): string | undefined => (typeof v === 'string' && v.length ? v : undefined);

const codexStatus = (status: unknown): 'running' | 'done' | 'error' => (status === 'completed' ? 'done' : status === 'failed' || status === 'error' ? 'error' : 'running');

const reasoningText = (item: Record<string, unknown>): string => {
  const summary = Array.isArray(item.summary) ? item.summary.map((s) => (typeof s === 'string' ? s : textOf(asObject(s)?.text))).filter(Boolean).join('\n') : '';
  return [textOf(item.text), summary].filter(Boolean).join('\n');
};

/** Convierte un aviso de Codex (`item/…`, `turn/…`, `error`) en lo que se pinta. */
export function codexItemEvents(method: string, params: Record<string, unknown>): WorkshopEvent[] {
  if (method === 'item/agentMessage/delta') {
    const delta = textOf(params.delta);
    const itemId = textOf(params.itemId);
    return delta ? [{ kind: 'text', text: delta, ...(itemId ? { id: `codex-text-${itemId}` } : {}) }] : [];
  }
  if (method === 'turn/completed') return [{ kind: 'idle' }];
  if (method === 'error') {
    const error = asObject(params.error);
    const message = textOf(error?.message) ?? 'Codex avisó de un error.';
    // Un reintento no termina el turno: el aviso se muestra y se sigue esperando.
    return params.willRetry === true ? [{ kind: 'note', text: `${message} (reintentando)` }] : [{ kind: 'note', text: message }, { kind: 'idle' }];
  }
  if (method !== 'item/started' && method !== 'item/completed') return [];
  const item = asObject(params.item);
  if (!item) return [];
  const id = textOf(item.id);
  const type = textOf(item.type);
  const done = method === 'item/completed';
  const key = (suffix: string) => (id ? `codex-${suffix}-${id}` : undefined);
  switch (type) {
    case 'agentMessage': {
      const text = textOf(item.text) ?? '';
      return text ? [{ kind: 'text', text, ...(key('text') ? { id: key('text')! } : {}), replace: done }] : [];
    }
    case 'plan': {
      const text = textOf(item.text) ?? '';
      return done && text ? [{ kind: 'text', text, ...(key('text') ? { id: key('text')! } : {}), replace: true }] : [];
    }
    case 'reasoning': {
      const text = reasoningText(item);
      return done && text ? [{ kind: 'thinking', text }] : [];
    }
    case 'commandExecution':
      return id ? [{ kind: 'tool', id, name: 'bash', detail: textOf(item.command) ?? '', status: codexStatus(item.status), ...(textOf(item.aggregatedOutput) ? { output: textOf(item.aggregatedOutput)! } : {}) }] : [];
    case 'fileChange':
      return id ? [{ kind: 'tool', id, name: 'patch', detail: JSON.stringify(item.changes ?? {}).slice(0, 600), status: codexStatus(item.status) }] : [];
    case 'mcpToolCall': {
      const result = item.result === undefined ? undefined : JSON.stringify(item.result).slice(0, 4000);
      return id ? [{ kind: 'tool', id, name: textOf(item.tool) ?? 'mcp', detail: JSON.stringify(item.arguments ?? {}).slice(0, 600), status: codexStatus(item.status), ...(result ? { output: result } : {}) }] : [];
    }
    // El mensaje del usuario ya está en el chat (lo puso el cuadro de escribir).
    case 'userMessage':
      return [];
    default:
      // Un tipo que aún no se pinta: se enseña como herramienta con lo que trajo, en vez de perderse.
      return id && done ? [{ kind: 'tool', id, name: type ?? 'codex', detail: JSON.stringify(item).slice(0, 600), status: 'done' }] : [];
  }
}

/** Una petición de permiso de Codex: el servidor espera la respuesta con ese id. */
export function codexApprovalItem(rpcId: number | string, method: string, params: Record<string, unknown>): Extract<AgentItem, { kind: 'tool' }> | null {
  const id = `codex-${rpcId}`;
  if (method === 'item/commandExecution/requestApproval') {
    return { kind: 'tool', id, name: 'bash', detail: textOf(params.command) ?? textOf(params.reason) ?? '', status: 'ask', requestId: String(rpcId) };
  }
  if (method === 'item/fileChange/requestApproval') {
    return { kind: 'tool', id, name: 'patch', detail: JSON.stringify(params.changes ?? params).slice(0, 600), status: 'ask', requestId: String(rpcId) };
  }
  return null;
}

/** Lo que produce una línea de Antigravity, ya como elementos del chat. */
export function agyWorkshopEvents(line: AgyLine): WorkshopEvent[] {
  const out: WorkshopEvent[] = [];
  if (line.kind === 'text' && line.text) out.push({ kind: 'text', text: line.text });
  if (line.kind === 'tool' && line.tool) {
    out.push({
      kind: 'tool',
      id: `agy-tool-${line.tool.index}`,
      name: line.tool.name,
      detail: '',
      status: line.tool.state === 'DONE' ? (line.tool.error ? 'error' : 'done') : 'running',
      ...(line.tool.error ? { output: line.tool.error } : {}),
    });
  }
  if (line.kind === 'result') {
    const status = line.result?.status;
    if (status && status !== 'SUCCESS') out.push({ kind: 'note', text: line.result?.error ?? 'Antigravity no pudo responder.' });
    // El texto final de la CLI es el bueno: los pedazos pueden haber partido una letra acentuada.
    else if (line.result?.text) out.push({ kind: 'text', text: line.result.text, replace: true });
    out.push({ kind: 'idle' });
  }
  return out;
}

/** Lo que produce una herramienta de OpenCode. */
export function openCodeToolEvent(tool: OpenCodeTool): WorkshopEvent {
  // OpenCode manda el nombre solo en el primer aviso; los siguientes van sin él y no deben pisarlo (salía «herramienta · Hecho»).
  const detail = tool.input === undefined ? '' : typeof tool.input === 'string' ? tool.input : toolDetail(tool.input);
  return { kind: 'tool', id: tool.id, name: tool.name ?? '', detail, status: tool.status === 'error' ? 'error' : tool.status, ...(tool.output ? { output: tool.output } : {}) };
}
