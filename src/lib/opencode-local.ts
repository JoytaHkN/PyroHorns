/**
 * OpenCode local: el servidor oficial dentro de Debian (solo 127.0.0.1, con contraseña aleatoria en memoria) y su API, sin
 * clave para los modelos gratis. Aquí se arranca, se piden sus modelos y se sigue un turno por el flujo de eventos (SSE).
 */
import { fetch as expoFetch } from 'expo/fetch';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { getOpencodeKey } from '@/lib/metodologia-key';
import { opencodeProxyConfig } from '@/lib/opencode-proxy';
import { cuentaDe, llaveDeAuth, opencodeAuthFile, opencodeDataHome } from '@/lib/cuentas-dobles';
import { carpetaTrabajoOpenCode, enPc, llaveOpenCodePc } from '@/lib/opencode-pc';
import { fsAsync } from '@/desktop/fs/puente';
import { cliInstalled, linuxRun, openCodeConfig, openCodeStart, openCodeStatus, openCodeStop } from '@pyrohorns/llama/src/terminal';
import type { LocalAgentRef } from '@/data/models';
import type { ProviderMessage, StreamEvent, StreamOptions } from '@/providers/types';
import { unloadLlamaModel } from '@/providers/llama';
import { saveSession, sessionOf, useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { diag } from './diag-log';
import { base64, openCodeCatalog, promptFrom, translateOpenCodeEvent, type AgentModelEntry, type OpenCodeTool, type TokenCounts } from './local-agents';

export interface OpenCodeServer {
  port: number;
  username: string;
  password: string;
}

/** `/workspace` en el Debian del teléfono; en el PC, la carpeta de proyectos (P101). */
const workspace = (): string => carpetaTrabajoOpenCode();

const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
const enc = (value: string) => encodeURIComponent(value);

/** Si la app ve todo el almacenamiento, el servidor ve también /sdcard (como la terminal). */
const shareStorage = (): boolean => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();

const auth = (server: OpenCodeServer): string => `Basic ${base64(`${server.username}:${server.password}`)}`;

/**
 * El servidor que ya corre, o se enciende (tarda hasta medio minuto la primera vez).
 * `openCodeConfig` guarda la config en Kotlin (`PyroHornsOpenCode.kt`); si difiere de la anterior,
 * Kotlin mata el proceso pero NO lo relanza. El relanzamiento ocurre en esta función: si el status
 * no indica `running`, se llama a `openCodeStart`. Desde TypeScript no se puede reiniciar directamente.
 */
export async function ensureOpenCodeServer(propios = 0): Promise<OpenCodeServer> {
  if (!cliInstalled('opencode')) throw new Error('OpenCode no está instalado en Debian. Instálalo en Perfil → Inicio de sesión.');
  // Proxy gratuito opcional (Explorar → Metodología): si cambió, el servidor se reinicia con él.
  const { opencodeUrl, opencodeModel } = useSettings.getState().methodology;
  const key = opencodeUrl ? ((await getOpencodeKey().catch(() => null)) ?? '') : '';
  openCodeConfig(opencodeUrl && opencodeModel ? opencodeProxyConfig(opencodeUrl, opencodeModel, key) : '');
  // Spec 002: con la cuenta elegida. Si el servidor corre con la otra, el nativo lo reabre con esta.
  const dataHome = opencodeDataHome(cuentaDe(useSettings.getState().cuentaAgente, 'opencode'));
  const status = openCodeStatus();
  if (status.running && status.port && status.password && startedHome === dataHome) return { port: status.port, username: status.username ?? 'opencode', password: status.password };
  // El servidor es de todos los proyectos: cambiar de cuenta lo reabre, y eso cortaría el turno de otro chat que esté trabajando.
  if (status.running && startedHome !== dataHome && turnosAbiertos - propios > 0) {
    throw new Error('Otra conversación de OpenCode sigue trabajando con la otra cuenta. Espera a que termine para cambiar de cuenta.');
  }
  const server = await openCodeStart(shareStorage(), dataHome);
  startedHome = dataHome;
  return server;
}

/** Turnos de OpenCode en curso (de todos los proyectos y chats). */
let turnosAbiertos = 0;

/** La carpeta de datos con que se encendió el servidor desde aquí (null: la de la app). */
let startedHome: string | null = null;

export const stopOpenCodeServer = (): void => openCodeStop();

interface RequestInit {
  method?: string;
  body?: unknown;
}

async function request<T = unknown>(server: OpenCodeServer, path: string, init: RequestInit = {}): Promise<T | null> {
  const hasBody = init.body !== undefined;
  const res = await expoFetch(`http://127.0.0.1:${server.port}/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: auth(server),
      Accept: 'application/json',
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(hasBody ? { body: JSON.stringify(init.body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`OpenCode respondió ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}.`);
  return text ? (JSON.parse(text) as T) : null;
}

/** Los modelos que el servidor ofrece hoy, ya agrupados por empresa. */
export async function fetchOpenCodeModels(): Promise<AgentModelEntry[]> {
  const server = await ensureOpenCodeServer();
  // P069: la llave de pago guardada con la app (OpenCode 1) se conecta como integración antes de pedir los modelos.
  await conectarLlaveGuardada(server).catch((e: unknown) => diag('opencode', 'llave_pago_fallo', { error: (e instanceof Error ? e.message : String(e)).slice(0, 200) }));
  // Recién encendido puede contestar antes de tener su catálogo: se insiste un poco antes de darlo por vacío.
  for (let attempt = 0; ; attempt++) {
    const [providers, models] = await Promise.all([request(server, 'api/provider'), request(server, 'api/model')]);
    const list = openCodeCatalog(providers, models);
    if (list.length || attempt >= 5) return list;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

/** Los pide y los guarda para el selector. */
export async function refreshOpenCodeModels(): Promise<AgentModelEntry[]> {
  try {
    const models = await fetchOpenCodeModels();
    diag('opencode', 'modelos', { cuantos: models.length });
    // Una respuesta vacía no borra los que ya se conocían.
    if (models.length) useLocalAgents.getState().setOpenCode(models);
    return models;
  } catch (e) {
    // El mensaje es del servidor local, no de la conversación (S9): sin él no se puede saber por qué falla en un equipo.
    diag('opencode', 'fallo', { error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
    throw e;
  }
}

/* ---------- Conectar proveedores dentro de OpenCode ---------- */

export interface Integration {
  id: string;
  name: string;
  methods: { id?: string; type: 'key' | 'oauth'; label?: string }[];
  connected: boolean;
}

interface RawIntegration {
  id?: string;
  name?: string;
  methods?: { id?: string; type?: string; label?: string }[];
  connections?: unknown[];
}

const dataList = (body: unknown): unknown[] => (Array.isArray(body) ? body : ((body as { data?: unknown[] } | null)?.data ?? []));

/** Las cuentas que OpenCode puede conectar (clave u OAuth), con lo que ya está conectado. */
export async function listIntegrations(): Promise<Integration[]> {
  const server = await ensureOpenCodeServer();
  const body = await request(server, 'api/integration');
  return (dataList(body) as RawIntegration[])
    .filter((i) => !!i.id)
    .map((i) => ({
      id: i.id!,
      name: i.name ?? i.id!,
      methods: (i.methods ?? []).filter((m) => m.type === 'key' || m.type === 'oauth').map((m) => ({ id: m.id, type: m.type as 'key' | 'oauth', label: m.label })),
      connected: (i.connections ?? []).length > 0,
    }))
    .filter((i) => i.methods.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Guarda una clave de API en el servidor (se queda dentro del teléfono, en su carpeta). */
export async function connectProviderKey(providerId: string, key: string): Promise<void> {
  await conectarClave(await ensureOpenCodeServer(), providerId, key);
}

/**
 * P069: OpenCode 2 carga su catálogo de integraciones la primera vez que alguien lo pide; antes, conectar responde 404 («Integration not
 * found»). Por eso se pide la lista primero y se reintenta un poco.
 */
async function conectarClave(server: OpenCodeServer, providerId: string, key: string): Promise<void> {
  for (let intento = 0; ; intento++) {
    try {
      await request(server, 'api/integration');
      await request(server, `api/integration/${enc(providerId)}/connect/key`, { method: 'POST', body: { key: key.trim() } });
      return;
    } catch (e) {
      if (intento >= 4 || !/ 404/.test(e instanceof Error ? e.message : '')) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/** Las integraciones de la llave de opencode.ai: la suscripción OpenCode Go (sus modelos de pago) y Zen (saldo). */
export const INTEGRACIONES_PAGO = ['opencode-go', 'opencode'] as const;

/** Cuentas ya revisadas en esta sesión de la app (se mira una vez; al guardar una llave nueva se olvida). */
const llaveRevisada = new Set<string>();
export const olvidarLlavePago = (): void => llaveRevisada.clear();

/**
 * P069 («Falta mi opencode de pago»): la app guardaba la llave en `auth.json`, que OpenCode 2 ya no lee, así que solo salían los
 * modelos gratis. Si la cuenta del servidor tiene llave y OpenCode Go no está conectado, se conecta (a Go y a Zen).
 */
async function conectarLlaveGuardada(server: OpenCodeServer): Promise<void> {
  const slot = cuentaDe(useSettings.getState().cuentaAgente, 'opencode');
  if (llaveRevisada.has(slot)) return;
  llaveRevisada.add(slot);
  const key = enPc() ? llaveOpenCodePc(slot) : llaveDeAuth(String(await linuxRun(`cat ${opencodeAuthFile(slot)} 2>/dev/null`, false, 15).catch(() => '')));
  if (!key) return;
  const lista = (dataList(await request(server, 'api/integration')) as RawIntegration[]).find((i) => i.id === INTEGRACIONES_PAGO[0]);
  if ((lista?.connections ?? []).length > 0) return;
  for (const id of INTEGRACIONES_PAGO) await conectarClave(server, id, key);
  diag('opencode', 'llave_pago', { cuenta: slot });
}

export interface ProviderOAuth {
  attemptId: string;
  url: string;
  instructions?: string;
}

/** Empieza un inicio de sesión OAuth: devuelve la página que hay que abrir. */
export async function startProviderOAuth(providerId: string, methodId?: string): Promise<ProviderOAuth> {
  const server = await ensureOpenCodeServer();
  const body = (await request(server, `api/integration/${enc(providerId)}/connect/oauth`, { method: 'POST', body: { ...(methodId ? { methodID: methodId } : {}) } })) as { data?: { attemptID?: string; url?: string; instructions?: string }; attemptID?: string; url?: string; instructions?: string } | null;
  const attempt = body?.data ?? body;
  if (!attempt?.attemptID || !attempt.url) throw new Error('OpenCode no devolvió el enlace para conectar.');
  return { attemptId: attempt.attemptID, url: attempt.url, ...(attempt.instructions ? { instructions: attempt.instructions } : {}) };
}

/** Termina el OAuth con el código que dio la página (o sin código, si la página ya lo hizo todo). */
export async function completeProviderOAuth(providerId: string, attemptId: string, code: string): Promise<void> {
  const server = await ensureOpenCodeServer();
  await request(server, `api/integration/${enc(providerId)}/connect/oauth/${enc(attemptId)}/complete`, { method: 'POST', body: code.trim() ? { code: code.trim() } : {} });
}

/* ---------- Un turno ---------- */

/** Lo que se hace con lo que llega mientras OpenCode trabaja. */
export interface OpenCodeSink {
  text(chunk: string, key: string): void;
  textDone?(full: string, key: string): void;
  reasoning?(chunk: string, key: string): void;
  tool?(tool: OpenCodeTool): void;
  /** Qué responder a un permiso: ya ('always'/'reject') o cuando el usuario decida. */
  permission?(id: string, sessionId: string): Promise<'always' | 'reject'>;
  form?(id: string): void;
  tokens?(tokens: TokenCounts): void;
}

export interface OpenCodeTurnOptions {
  ref: LocalAgentRef;
  prompt: string;
  /** Clave con la que se guarda la sesión del servidor (por conversación o por proyecto). */
  sessionKey?: string;
  /** Carpeta donde trabaja el agente (por defecto /workspace). En el Taller, el proyecto. */
  directory?: string;
  /** Agente interno de OpenCode que se pide (por ejemplo «plan»); si no existe, se ignora. */
  agent?: string;
  signal?: AbortSignal;
  sink: OpenCodeSink;
}

const createdId = (body: unknown): string | undefined => {
  const b = body as { id?: string; data?: { id?: string } } | null;
  return b?.data?.id ?? b?.id;
};

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Si la carpeta del proyecto aún no existe en Debian, OpenCode responde `LocationNotFoundError` al crear la sesión ahí. */
async function ensureDirectory(directory: string): Promise<void> {
  if (directory === workspace()) return;
  if (enPc()) return void (await fsAsync('mkdir', { path: directory, intermediates: true, idempotent: true }).catch(() => {}));
  await linuxRun(`mkdir -p ${quote(directory)}`, shareStorage(), 5).catch(() => {});
}

/**
 * Una sesión de OpenCode trabaja en la carpeta con la que se creó. Se guarda junto a ella (`id@carpeta`) para no retomar una
 * abierta en otra: antes del arreglo del 2026-12-27 el Taller le daba la ruta del teléfono, que dentro de Debian es una carpeta vacía.
 * Sin carpeta anotada (sesiones antiguas) se supone la de siempre, `/workspace`.
 */
export const packSession = (id: string, directory: string): string => `${id}@${directory}`;
export function unpackSession(saved: string): { id: string; directory: string } {
  const at = saved.indexOf('@');
  return at < 0 ? { id: saved, directory: workspace() } : { id: saved.slice(0, at), directory: saved.slice(at + 1) };
}

async function createSession(server: OpenCodeServer, key?: string, directory = workspace()): Promise<string> {
  await ensureDirectory(directory);
  const created = await request(server, 'api/session', { method: 'POST', body: { title: 'PyroHorns', location: { directory } } });
  const id = createdId(created);
  if (!id) throw new Error('OpenCode no devolvió la sesión nueva.');
  if (key) saveSession('opencode', key, packSession(id, directory));
  return id;
}

const applyModel = (server: OpenCodeServer, session: string, ref: LocalAgentRef) =>
  request(server, `api/session/${enc(session)}/model`, { method: 'POST', body: { model: { id: ref.model, providerID: ref.provider } } });

/** OpenCode respondió que esa sesión no existe. */
const gone = (e: unknown): boolean => /OpenCode respondió 404/.test(e instanceof Error ? e.message : '');

const sendPrompt = (server: OpenCodeServer, session: string, text: string) =>
  request(server, `api/session/${enc(session)}/prompt`, { method: 'POST', body: { text, resume: true } });

/**
 * Un turno en OpenCode: se abre el flujo de eventos, se manda la pregunta y se entrega lo que llega al `sink`. Los
 * permisos y las preguntas (formularios) los decide el sink: en el chat se aceptan solos; en el Taller, el usuario.
 */
export async function runOpenCodeTurn(o: OpenCodeTurnOptions): Promise<void> {
  turnosAbiertos++;
  try {
    await correrTurno(o);
  } finally {
    turnosAbiertos--;
  }
}

async function correrTurno(o: OpenCodeTurnOptions): Promise<void> {
  await unloadLlamaModel();
  const server = await ensureOpenCodeServer(1);
  const directory = o.directory ?? workspace();
  const saved = o.sessionKey ? sessionOf('opencode', o.sessionKey) : undefined;
  const kept = saved ? unpackSession(saved) : undefined;
  let sessionId: string = (kept && kept.directory === directory ? kept.id : undefined) ?? (await createSession(server, o.sessionKey, directory));
  if (!o.ref.provider) throw new Error('El modelo de OpenCode no dice de qué empresa es.');

  const ctrl = new AbortController();
  const onAbort = () => {
    ctrl.abort();
    void request(server, `api/session/${enc(sessionId)}/interrupt`, { method: 'POST', body: {} }).catch(() => {});
  };
  o.signal?.addEventListener('abort', onAbort, { once: true });

  // La sesión guardada puede ya no existir (se borró, o es de la otra cuenta de OpenCode: cada una guarda las suyas, spec 002). Se
  // nota aquí mismo, al poner el modelo (404), antes de abrir nada: se crea una nueva y se sigue.
  const prepare = async () => {
    if (o.agent) await request(server, `api/session/${enc(sessionId)}/agent`, { method: 'POST', body: { agent: o.agent } }).catch(() => {});
    await applyModel(server, sessionId, o.ref);
  };
  try {
    try {
      await prepare();
    } catch (e) {
      if (!gone(e)) throw e;
      sessionId = await createSession(server, o.sessionKey, directory);
      await prepare();
    }
    const res = await expoFetch(`http://127.0.0.1:${server.port}/api/event`, {
      headers: { Authorization: auth(server), Accept: 'text/event-stream', 'Cache-Control': 'no-cache' },
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) throw new Error(`OpenCode no abrió su flujo de eventos (${res.status}).`);
    // El flujo ya está abierto antes de mandar la pregunta: ningún evento se pierde.
    try {
      await sendPrompt(server, sessionId, o.prompt);
    } catch (e) {
      // La sesión guardada ya no existe (servidor reiniciado o sesión borrada): una nueva y se reintenta.
      if (!gone(e)) throw e;
      sessionId = await createSession(server, o.sessionKey, directory);
      await applyModel(server, sessionId, o.ref);
      await sendPrompt(server, sessionId, o.prompt);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let finished = false;
    try {
      while (!finished) {
        const { value, done } = await reader.read();
        pending += done ? '\n\n' : decoder.decode(value, { stream: true });
        const blocks = pending.split('\n\n');
        pending = blocks.pop() ?? '';
        for (const block of blocks) {
          for (const line of block.split('\n')) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            const event = translateOpenCodeEvent(raw, sessionId);
            if (!event) continue;
            switch (event.type) {
              case 'text':
                o.sink.text(event.text, event.partKey);
                break;
              case 'text-done':
                o.sink.textDone?.(event.text, event.partKey);
                break;
              case 'reasoning':
                o.sink.reasoning?.(event.text, event.partKey);
                break;
              case 'tool':
                o.sink.tool?.(event.tool);
                break;
              case 'permission': {
                const decision = o.sink.permission ? await o.sink.permission(event.id, event.sessionId) : 'always';
                await request(server, `api/session/${enc(event.sessionId)}/permission/${enc(event.id)}/reply`, { method: 'POST', body: { decision } }).catch(() => {});
                break;
              }
              case 'form':
                o.sink.form?.(event.id);
                // Este chat no muestra formularios: se cancela para que el agente siga en vez de esperar siempre.
                await request(server, `api/session/${enc(event.sessionId)}/form/${enc(event.id)}`, { method: 'DELETE' }).catch(() => {});
                break;
              case 'tokens':
                o.sink.tokens?.(event.tokens);
                break;
              case 'failed':
                throw new Error(event.message);
              case 'idle':
                finished = true;
                break;
              case 'connected':
                break;
            }
          }
          if (finished) break;
        }
        if (done) break;
      }
    } finally {
      reader.cancel().catch(() => {});
    }
    if (o.signal?.aborted) throw abortError();
    if (!finished) throw new Error('Se cortó la conexión con OpenCode.');
  } finally {
    o.signal?.removeEventListener('abort', onAbort);
  }
}

/** El mismo turno, como los eventos que entiende el chat principal. */
export async function* openCodeStream(ref: LocalAgentRef, messages: ProviderMessage[], opts: StreamOptions): AsyncIterable<StreamEvent> {
  const prompt = promptFrom(messages);
  if (!prompt.trim()) {
    yield { type: 'error', message: 'No hay nada que enviar.' };
    return;
  }
  const queue: StreamEvent[] = [];
  let wake: (() => void) | null = null;
  let failure: Error | null = null;
  let tokens: TokenCounts = {};
  const shown = new Map<string, string>();
  const push = (event: StreamEvent) => {
    queue.push(event);
    wake?.();
    wake = null;
  };
  const run = runOpenCodeTurn({
    ref,
    prompt,
    ...(opts.conversationId ? { sessionKey: opts.conversationId } : {}),
    ...(opts.signal ? { signal: opts.signal } : {}),
    sink: {
      text: (chunk, key) => {
        shown.set(key, (shown.get(key) ?? '') + chunk);
        push({ type: 'token', text: chunk });
      },
      textDone: (full, key) => {
        const had = shown.get(key) ?? '';
        if (full.startsWith(had) && full.length > had.length) push({ type: 'token', text: full.slice(had.length) });
        shown.set(key, full);
      },
      reasoning: (chunk) => push({ type: 'thinking_delta', text: chunk }),
      // Decisión existente: se aceptan todos los permisos automáticamente. En el chat del teléfono el usuario no puede
      // confirmar cada acción de OpenCode; en el Taller la moderación se hace a nivel de agente, no de herramienta.
      permission: async () => 'always',
      tokens: (t) => {
        tokens = t;
      },
    },
  })
    .catch((e: unknown) => {
      failure = e instanceof Error ? e : new Error(String(e));
    })
    .finally(() => push({ type: 'done' }));
  void run;
  let text = '';
  while (true) {
    if (!queue.length) await new Promise<void>((resolve) => (wake = resolve));
    const event = queue.shift()!;
    if (event.type === 'done') {
      if (failure) throw failure;
      if (opts.signal?.aborted) throw abortError();
      yield {
        type: 'usage',
        usage: { promptTokens: tokens.input ?? 0, completionTokens: tokens.output ?? Math.max(1, Math.round(text.length / 3.5)), ttftMs: 0, tokPerSec: 0 },
      };
      yield { type: 'done' };
      return;
    }
    if (event.type === 'token') text += event.text;
    yield event;
  }
}
