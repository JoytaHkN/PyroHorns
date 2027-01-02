/**
 * Agentes locales sin terminal: OpenCode (su servidor oficial dentro de Debian) y Antigravity (`agy`).
 * Puro: cómo se leen sus modelos y su salida, cómo se arma cada orden y cómo se junta una conversación.
 * Lo que abre procesos o habla con el servidor está en `agy-local.ts` y `opencode-local.ts`.
 *
 * Formas comprobadas con la CLI y con and-code (MIT) el 2026-12-15.
 */

export type LocalRuntime = 'opencode' | 'agy';

export const RUNTIME_LABEL: Record<LocalRuntime, string> = {
  opencode: 'OpenCode · Local',
  agy: 'Antigravity · Local',
};

/** Modelo de un agente local, ya resuelto para el selector. */
export interface AgentModelEntry {
  /** Id en el catálogo de la app (`opencode-local:…` o `agy-local:…`). */
  id: string;
  name: string;
  /** Descripción del proveedor, si el servidor la ofrece. */
  description?: string;
  /** OpenCode: empresa del modelo y su id dentro de ella. */
  providerId?: string;
  providerName?: string;
  modelId?: string;
  /** Qué id técnico se muestra debajo del nombre. */
  technical: string;
  /** Razonamiento (se marca con un icono en el selector). */
  thinking?: boolean;
  /** El servidor declara compatibilidad con herramientas. */
  tools?: boolean;
  /** P071: lo que el servidor cuenta de cada modelo, para repartirlos por actividad. */
  context?: number;
  vision?: boolean;
  /** Costo por millón de tokens (0 = gratis). */
  costIn?: number;
  costOut?: number;
}

/* ---------- Antigravity: modelos ---------- */

export interface AgyModel {
  slug: string;
  label: string;
  base: string;
  effort?: string;
}

/** Los únicos sufijos que la CLI separa en `--effort`; `-thinking` es parte del nombre. */
const AGY_EFFORTS = new Set(['low', 'medium', 'high']);

/**
 * Una línea por modelo: el primer token es el id que acepta `--model` y lo demás es su nombre.
 * Versiones anteriores imprimían solo el id, o solo el nombre con variante entre paréntesis.
 */
export function parseAgyModels(output: string): AgyModel[] {
  const out: AgyModel[] = [];
  for (const raw of output.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const cut = line.search(/\s/);
    const slug = cut < 0 ? line : line.slice(0, cut);
    const label = cut < 0 ? '' : line.slice(cut).trim();
    if (!slug) continue;
    const parts = slug.split('-');
    const last = parts[parts.length - 1]!;
    const effort = parts.length > 1 && AGY_EFFORTS.has(last) ? last : undefined;
    out.push({ slug, label: label || slug, base: effort ? parts.slice(0, -1).join('-') : slug, ...(effort ? { effort } : {}) });
  }
  return out;
}

/** Lo que se pasa a la CLI para un id del selector: un modelo con esfuerzo lo exige (y uno sin él lo rechaza). */
export function agyModelArgs(slug?: string): string[] {
  const id = slug?.trim();
  if (!id || id === 'default') return [];
  const parts = id.split('-');
  const last = parts[parts.length - 1]!;
  const effort = parts.length > 1 && AGY_EFFORTS.has(last) ? last : undefined;
  return ['--model', effort ? parts.slice(0, -1).join('-') : id, ...(effort ? ['--effort', effort] : [])];
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * El shell no tiene D-Bus ni navegador local: con estas señales de sesión remota la CLI guarda el
 * token en un archivo de `$HOME` en vez de esperar un llavero (hay que ponerlas en *todas* las
 * órdenes de `agy`, no solo al entrar: el almacén se elige por proceso).
 */
const AGY_REMOTE = `export SSH_CONNECTION='127.0.0.1 22 127.0.0.1 22' SSH_CLIENT='127.0.0.1 22 22' SSH_TTY=/dev/pts/0; export AGY_CLI_DISABLE_AUTO_UPDATE=1 AGY_CLI_HIDE_ACCOUNT_INFO=1;`;

export type AgyAccess = 'plan' | 'ask' | 'edits' | 'full';

/** Los modelos de la cuenta (`agy models`). Sin terminal: una orden corta. */
export const agyModelsScript = (): string => `${AGY_REMOTE} export CI=1; cd /workspace 2>/dev/null || cd /; exec agy models`;

/**
 * `agy login --no-browser`: texto plano (la URL y «pega el código»), sin la pantalla interactiva de la
 * CLI. Con `agy` a secas, una versión con asistente de primer uso (menús «Next», tutorial) dejaba el
 * inicio colgado sin mostrar nunca la página de Google.
 */
export const agyLoginScript = (): string =>
  `${AGY_REMOTE} unset CI; cd /workspace 2>/dev/null || cd /; exec script -qefc 'stty rows 24 cols 1000 2>/dev/null; exec agy login --no-browser' /dev/null`;

export interface AgyTurn {
  prompt: string;
  model?: string;
  conversationId?: string;
  access?: AgyAccess;
}

const AGY_MODE: Record<AgyAccess, string[]> = {
  plan: ['--mode', 'plan'],
  ask: ['--mode', 'plan'],
  edits: ['--mode', 'accept-edits'],
  full: ['--dangerously-skip-permissions'],
};

/** Un turno de Antigravity: `--print` va al final con el texto justo detrás (todo lo demás delante). */
export function agyTurnScript(t: AgyTurn & { cwd?: string }): string {
  const args = ['--output-format', 'stream-json'];
  if (t.conversationId) args.push('--conversation', quote(t.conversationId));
  args.push(...agyModelArgs(t.model));
  args.push(...AGY_MODE[t.access ?? 'plan']);
  args.push('--print', quote(t.prompt));
  const cwd = t.cwd?.trim() ? quote(t.cwd) : '/workspace';
  return `${AGY_REMOTE} export CI=1; cd ${cwd} 2>/dev/null || cd /; exec agy ${args.join(' ')}`;
}

/* ---------- Antigravity: salida stream-json ---------- */

export interface AgyTool {
  name: string;
  state: string;
  /** Número del paso: identifica la herramienta entre sus actualizaciones. */
  index: number;
  error?: string;
}

export interface AgyLine {
  kind: 'init' | 'text' | 'tool' | 'result' | 'other';
  conversationId?: string;
  model?: string;
  text?: string;
  tool?: AgyTool;
  result?: { text?: string; error?: string; status?: string };
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length ? v : undefined);

/** Una línea NDJSON de `agy --output-format stream-json`; lo que no se entiende no cambia nada. */
export function parseAgyLine(line: string): AgyLine | null {
  let root: unknown;
  try {
    root = JSON.parse(line);
  } catch {
    return null;
  }
  if (!root || typeof root !== 'object') return null;
  const m = root as Record<string, unknown>;
  const conversationId = str(m.conversation_id);
  const base = conversationId ? { conversationId } : {};
  const event = str(m.event);
  if (event === 'init') {
    const init = (m.init ?? {}) as Record<string, unknown>;
    return { kind: 'init', ...base, ...(str(init.model) ? { model: str(init.model)! } : {}) };
  }
  if (event === 'step_update') {
    const step = (m.step_update ?? {}) as Record<string, unknown>;
    if (step.step_type === 'agent_response') {
      const delta = str(step.text_delta);
      return delta ? { kind: 'text', ...base, text: delta } : { kind: 'other', ...base };
    }
    if (step.step_type === 'tool') {
      const info = (step.tool_info ?? {}) as Record<string, unknown>;
      const error = info.error;
      const errorText = typeof error === 'string' ? error : error && typeof error === 'object' ? str((error as Record<string, unknown>).message) ?? JSON.stringify(error) : undefined;
      return {
        kind: 'tool',
        ...base,
        tool: { name: str(info.name) ?? str(step.tool_name) ?? 'herramienta', state: str(step.state) ?? '', index: typeof step.step_index === 'number' ? step.step_index : 0, ...(errorText ? { error: errorText } : {}) },
      };
    }
    return { kind: 'other', ...base };
  }
  if (event === 'result') {
    const result = (m.result ?? {}) as Record<string, unknown>;
    return { kind: 'result', ...base, result: { text: str(result.response), error: str(result.error), status: str(result.status) } };
  }
  return { kind: 'other', ...base };
}

/* ---------- OpenCode: catálogo ---------- */

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : Array.isArray((v as { data?: unknown[] })?.data) ? (v as { data: unknown[] }).data : []);

interface RawProvider {
  id?: string;
  name?: string;
  activation?: string;
}

interface RawModel {
  id?: string;
  name?: string;
  description?: string;
  providerID?: string;
  enabled?: boolean;
  limit?: { context?: number };
  capabilities?: { input?: string[]; tools?: boolean };
  compatibility?: { reasoningField?: string };
  cost?: { input?: number; output?: number }[];
}

/**
 * Los modelos que el servidor ofrece hoy (`api/provider` y `api/model` en el protocolo nuevo).
 * Un modelo sin empresa conocida se agrupa bajo su id. Sin repetir y en orden.
 */
export function openCodeCatalog(providersBody: unknown, modelsBody: unknown): AgentModelEntry[] {
  const providers = listOf(providersBody) as RawProvider[];
  const models = listOf(modelsBody) as RawModel[];
  const nameOf = new Map<string, string>();
  for (const p of providers) if (p?.id) nameOf.set(p.id, p.name || p.id);
  const out = new Map<string, AgentModelEntry>();
  for (const m of models) {
    const providerId = m?.providerID || '';
    const modelId = m?.id || '';
    if (!providerId || !modelId || m.enabled === false) continue;
    const id = openCodeModelId(providerId, modelId);
    if (out.has(id)) continue;
    const cost = m.cost?.[0];
    out.set(id, {
      id,
      name: m.name || modelId,
      ...(typeof m.description === 'string' && m.description.trim() ? { description: m.description.trim().slice(0, 240) } : {}),
      providerId,
      providerName: nameOf.get(providerId) ?? providerId,
      modelId,
      technical: `${providerId}/${modelId}`,
      thinking: !!m.compatibility?.reasoningField,
      tools: !!m.capabilities?.tools,
      ...(m.limit?.context ? { context: m.limit.context } : {}),
      vision: !!m.capabilities?.input?.includes('image'),
      costIn: cost?.input ?? 0,
      costOut: cost?.output ?? 0,
    });
  }
  return [...out.values()].sort((a, b) => (a.providerName ?? '').localeCompare(b.providerName ?? '', 'es') || a.name.localeCompare(b.name, 'es'));
}

export const OPENCODE_PREFIX = 'opencode-local:';
export const AGY_PREFIX = 'agy-local:';
export const openCodeModelId = (providerId: string, modelId: string): string => `${OPENCODE_PREFIX}${providerId}/${modelId}`;
export const agyModelId = (slug: string): string => `${AGY_PREFIX}${slug}`;

/* ---------- OpenCode: eventos (SSE) ---------- */

export interface TokenCounts {
  input?: number;
  output?: number;
}

/** Una herramienta de OpenCode mientras corre (se muestra como tarjeta en el Taller). */
export interface OpenCodeTool {
  id: string;
  name?: string;
  status: 'running' | 'done' | 'error';
  input?: unknown;
  output?: string;
  error?: string;
}

export type OpenCodeEvent =
  | { type: 'connected' }
  | { type: 'text'; text: string; partKey: string }
  | { type: 'text-done'; text: string; partKey: string }
  | { type: 'reasoning'; text: string; partKey: string }
  | { type: 'tool'; tool: OpenCodeTool }
  | { type: 'idle'; sessionId: string; aborted?: boolean }
  | { type: 'failed'; sessionId: string; message: string }
  | { type: 'permission'; sessionId: string; id: string }
  | { type: 'form'; sessionId: string; id: string }
  | { type: 'tokens'; tokens: TokenCounts };

/** Junta el texto de la salida de una herramienta (solo las partes de texto). */
function toolOutput(content: unknown): string | undefined {
  if (!Array.isArray(content)) return typeof content === 'string' ? content : undefined;
  const text = content
    .map((part) => (part && typeof part === 'object' && (part as Record<string, unknown>).type === 'text' ? str((part as Record<string, unknown>).text) : undefined))
    .filter((t): t is string => !!t)
    .join('');
  return text || undefined;
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Traduce un `data:` del flujo de eventos del servidor; solo lo de la sesión propia. */
export function translateOpenCodeEvent(raw: string, sessionId: string): OpenCodeEvent | null {
  let env: unknown;
  try {
    env = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!env || typeof env !== 'object') return null;
  const e = env as Record<string, unknown>;
  const type = str(e.type);
  const data = (e.data ?? {}) as Record<string, unknown>;
  if (!type) return null;
  const sid = str(data.sessionID) ?? '';
  const mine = sid === sessionId;
  // Clave de la parte: mensaje + clase (texto o razonamiento) + orden, igual que en el servidor. NO lleva el nombre del evento: el delta
  // y el final (`ended`) de una misma parte deben dar la misma clave; si no, el final se pinta como una respuesta nueva (salía dos veces).
  const partKey = `${str(data.assistantMessageID) ?? ''}:${num(data.ordinal) ?? 0}:${type.startsWith('session.reasoning.') ? 'reasoning' : 'text'}`;
  switch (type) {
    case 'server.connected':
      return { type: 'connected' };
    case 'session.text.delta':
      return mine && str(data.delta) ? { type: 'text', text: str(data.delta)!, partKey } : null;
    case 'session.text.ended':
      return mine && typeof data.text === 'string' ? { type: 'text-done', text: data.text, partKey } : null;
    case 'session.reasoning.delta':
      return mine && str(data.delta) ? { type: 'reasoning', text: str(data.delta)!, partKey } : null;
    case 'session.execution.succeeded':
      return mine ? { type: 'idle', sessionId: sid } : null;
    case 'session.execution.interrupted':
      return mine ? { type: 'idle', sessionId: sid, aborted: true } : null;
    case 'session.execution.failed': {
      if (!mine) return null;
      const error = (data.error ?? {}) as Record<string, unknown>;
      return { type: 'failed', sessionId: sid, message: str(error.message) ?? 'La sesión de OpenCode falló.' };
    }
    case 'session.tool.input.started': {
      const id = str(data.id);
      return mine && id ? { type: 'tool', tool: { id, ...(str(data.name) ? { name: str(data.name)! } : {}), status: 'running' } } : null;
    }
    case 'session.tool.input.ended': {
      const id = str(data.id);
      if (!mine || !id) return null;
      let input: unknown;
      try {
        input = JSON.parse(str(data.text) ?? '');
      } catch {
        input = str(data.text);
      }
      return { type: 'tool', tool: { id, status: 'running', ...(input !== undefined ? { input } : {}) } };
    }
    case 'session.tool.called': {
      const id = str(data.id);
      return mine && id ? { type: 'tool', tool: { id, status: 'running', ...(data.input !== undefined ? { input: data.input } : {}) } } : null;
    }
    case 'session.tool.success': {
      const id = str(data.id);
      if (!mine || !id) return null;
      const output = toolOutput(data.content);
      return { type: 'tool', tool: { id, status: 'done', ...(output ? { output } : {}) } };
    }
    case 'session.tool.failed': {
      const id = str(data.id);
      if (!mine || !id) return null;
      const error = (data.error ?? {}) as Record<string, unknown>;
      return { type: 'tool', tool: { id, status: 'error', ...(str(error.message) ? { error: str(error.message)! } : {}) } };
    }
    case 'permission.asked':
      return mine && str(data.id) ? { type: 'permission', sessionId: sid, id: str(data.id)! } : null;
    case 'form.created': {
      const form = (data.form ?? {}) as Record<string, unknown>;
      const id = str(form.id) ?? str(data.id);
      const formSession = str(form.sessionID) ?? sid;
      return formSession === sessionId && id ? { type: 'form', sessionId, id } : null;
    }
    case 'session.step.ended': {
      const tokens = (data.tokens ?? {}) as Record<string, unknown>;
      if (!mine) return null;
      const input = num(tokens.input);
      const output = num(tokens.output);
      return input === undefined && output === undefined ? null : { type: 'tokens', tokens: { ...(input !== undefined ? { input } : {}), ...(output !== undefined ? { output } : {}) } };
    }
    default:
      return null;
  }
}

/* ---------- Comunes ---------- */

/** La última pregunta del usuario (con el contexto que la app le haya añadido): lo que recibe el agente. */
export function promptFrom(messages: { role: string; content: string }[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role === 'user' && m.content.trim()) return m.content;
  }
  return messages
    .map((m) => m.content)
    .filter((t) => t.trim())
    .join('\n\n');
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 de un texto UTF-8 (para la autenticación básica); sin depender de `btoa`. */
export function base64(text: string): string {
  const bytes: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + (b === undefined ? '=' : B64[(n >> 6) & 63]!) + (c === undefined ? '=' : B64[n & 63]!);
  }
  return out;
}

/** Quita los colores y las secuencias de la terminal. */
// eslint-disable-next-line no-control-regex
export const stripAnsi = (text: string): string => text.replace(/\u001b\[[0-9;?]*[A-Za-z]|\u001b\][^\u0007]*\u0007|\u001b[=>][0-9;]*[a-zA-Z]?/g, '');

/* ---------- Antigravity: pantalla de inicio de sesión ---------- */

const OAUTH_PREFIX = 'https://accounts.google.com/o/oauth2/auth?';
/** Caracteres que puede llevar una URL partida por el ancho de la terminal (sin espacios). */
const URL_CONTINUATION = /^[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/;

/** Ya se pintó el menú «1. Google OAuth / 2. Proyecto de Google Cloud» (se acepta con Intro). */
export const agyLoginMenuVisible = (clean: string): boolean => /select login method/i.test(clean);

/** La CLI pide pegar el código de la página. */
export const agyAwaitingCode = (clean: string): boolean =>
  /paste the authorization code|paste it below|authorization code\.\.\./i.test(clean);

export const agySignedIn = (clean: string): boolean => /successfully signed in|you are signed in|signed in as/i.test(clean);

export function agyLoginFailure(clean: string): string | null {
  const m = /login cancelled|token exchange failed|invalid state parameter|no authorization code received|authorization code cannot be empty|failed to sign in/i.exec(clean);
  return m ? `Antigravity rechazó el inicio de sesión (${m[0]}).` : null;
}

/** Eligió abrir un navegador local, que aquí no existe. */
export const agyLocalBrowserMode = (clean: string): boolean => /local chrome mode/i.test(clean);

/**
 * La última URL de OAuth pintada, juntando las líneas en que la terminal la partió. Se ancla en el
 * principio documentado (`accounts.google.com`) para no abrir otra cosa.
 */
export function agyOAuthUrl(clean: string): string | null {
  const lines = clean.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const start = lines[i]!.indexOf(OAUTH_PREFIX);
    if (start < 0) continue;
    const head = lines[i]!.slice(start).trim();
    if (head.includes(' ')) {
      const single = head.split(/\s+/)[0]!;
      return single.length > OAUTH_PREFIX.length ? single : null;
    }
    let url = head;
    for (let j = i + 1; j < lines.length; j++) {
      const candidate = lines[j]!.trim();
      if (!candidate || !URL_CONTINUATION.test(candidate)) break;
      url += candidate;
    }
    return url.length > OAUTH_PREFIX.length ? url : null;
  }
  return null;
}
