/**
 * OpenCode local: el servidor oficial dentro de Debian (solo 127.0.0.1, con contraseña aleatoria en memoria) y su API, sin
 * clave para los modelos gratis. Aquí se arranca, se piden sus modelos y se sigue un turno por el flujo de eventos (SSE).
 */
import { fetch as expoFetch } from 'expo/fetch';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { openCodeStart, openCodeStatus, openCodeStop } from '@pyrohorns/llama/src/terminal';
import type { LocalAgentRef } from '@/data/models';
import type { ProviderMessage, StreamEvent, StreamOptions } from '@/providers/types';
import { unloadLlamaModel } from '@/providers/llama';
import { saveSession, sessionOf, useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { base64, openCodeCatalog, promptFrom, translateOpenCodeEvent, type AgentModelEntry, type TokenCounts } from './local-agents';

export interface OpenCodeServer {
  port: number;
  username: string;
  password: string;
}

const WORKSPACE = '/workspace';

const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
const enc = (value: string) => encodeURIComponent(value);

/** Si la app ve todo el almacenamiento, el servidor ve también /sdcard (como la terminal). */
const shareStorage = (): boolean => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();

const auth = (server: OpenCodeServer): string => `Basic ${base64(`${server.username}:${server.password}`)}`;

/** El servidor que ya corre, o se enciende (tarda hasta medio minuto la primera vez). */
export async function ensureOpenCodeServer(): Promise<OpenCodeServer> {
  const status = openCodeStatus();
  if (status.running && status.port && status.password) return { port: status.port, username: status.username ?? 'opencode', password: status.password };
  return openCodeStart(shareStorage());
}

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
  const [providers, models] = await Promise.all([request(server, 'api/provider'), request(server, 'api/model')]);
  return openCodeCatalog(providers, models);
}

/** Los pide y los guarda para el selector. */
export async function refreshOpenCodeModels(): Promise<AgentModelEntry[]> {
  const models = await fetchOpenCodeModels();
  useLocalAgents.getState().setOpenCode(models);
  return models;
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
  const server = await ensureOpenCodeServer();
  await request(server, `api/integration/${enc(providerId)}/connect/key`, { method: 'POST', body: { key: key.trim() } });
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

const createdId = (body: unknown): string | undefined => {
  const b = body as { id?: string; data?: { id?: string } } | null;
  return b?.data?.id ?? b?.id;
};

async function createSession(server: OpenCodeServer, chat?: string): Promise<string> {
  const created = await request(server, 'api/session', { method: 'POST', body: { title: 'PyroHorns', location: { directory: WORKSPACE } } });
  const id = createdId(created);
  if (!id) throw new Error('OpenCode no devolvió la sesión nueva.');
  if (chat) saveSession('opencode', chat, id);
  return id;
}

const applyModel = (server: OpenCodeServer, session: string, ref: LocalAgentRef) =>
  request(server, `api/session/${enc(session)}/model`, { method: 'POST', body: { model: { id: ref.model, providerID: ref.provider } } });

const sendPrompt = (server: OpenCodeServer, session: string, text: string) =>
  request(server, `api/session/${enc(session)}/prompt`, { method: 'POST', body: { text, resume: true } });

/**
 * Un turno en OpenCode: se abre el flujo de eventos, se manda la pregunta y se traduce lo que llega. Los permisos que pide
 * se aceptan (el agente trabaja solo, como `agy` con «always-proceed») y las preguntas de formulario se cancelan para no
 * dejar el turno esperando algo que este chat no puede mostrar.
 */
export async function* openCodeStream(ref: LocalAgentRef, messages: ProviderMessage[], opts: StreamOptions): AsyncIterable<StreamEvent> {
  await unloadLlamaModel();
  const prompt = promptFrom(messages);
  if (!prompt.trim()) {
    yield { type: 'error', message: 'No hay nada que enviar.' };
    return;
  }
  const server = await ensureOpenCodeServer();
  const chat = opts.conversationId;
  const saved = chat ? sessionOf('opencode', chat) : undefined;
  let sessionId: string = saved ?? (await createSession(server, chat));
  if (!ref.provider) throw new Error('El modelo de OpenCode no dice de qué empresa es.');

  const ctrl = new AbortController();
  const onAbort = () => {
    ctrl.abort();
    void request(server, `api/session/${enc(sessionId)}/interrupt`, { method: 'POST', body: {} }).catch(() => {});
  };
  opts.signal?.addEventListener('abort', onAbort, { once: true });

  const started = Date.now();
  let firstAt = 0;
  let text = '';
  let tokens: TokenCounts = {};
  const parts = new Map<string, string>();
  try {
    await applyModel(server, sessionId, ref);
    const res = await expoFetch(`http://127.0.0.1:${server.port}/api/event`, {
      headers: { Authorization: auth(server), Accept: 'text/event-stream', 'Cache-Control': 'no-cache' },
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) throw new Error(`OpenCode no abrió su flujo de eventos (${res.status}).`);
    // El flujo ya está abierto antes de mandar la pregunta: ningún evento se pierde.
    try {
      await sendPrompt(server, sessionId, prompt);
    } catch (e) {
      // La sesión guardada ya no existe (servidor reiniciado o sesión borrada): una nueva y se reintenta.
      if (!/404/.test(e instanceof Error ? e.message : '')) throw e;
      sessionId = await createSession(server, chat);
      await applyModel(server, sessionId, ref);
      await sendPrompt(server, sessionId, prompt);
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
              case 'text': {
                parts.set(event.partKey, (parts.get(event.partKey) ?? '') + event.text);
                text += event.text;
                firstAt ||= Date.now();
                yield { type: 'token', text: event.text };
                break;
              }
              case 'text-done': {
                // El texto final es el bueno; solo se añade lo que falte.
                const shown = parts.get(event.partKey) ?? '';
                if (event.text.startsWith(shown) && event.text.length > shown.length) {
                  const rest = event.text.slice(shown.length);
                  text += rest;
                  yield { type: 'token', text: rest };
                }
                parts.set(event.partKey, event.text);
                break;
              }
              case 'reasoning':
                firstAt ||= Date.now();
                yield { type: 'thinking_delta', text: event.text };
                break;
              case 'permission':
                await request(server, `api/session/${enc(sessionId)}/permission/${enc(event.id)}/reply`, { method: 'POST', body: { decision: 'always' } }).catch(() => {});
                break;
              case 'form':
                await request(server, `api/session/${enc(sessionId)}/form/${enc(event.id)}`, { method: 'DELETE' }).catch(() => {});
                break;
              case 'tokens':
                tokens = event.tokens;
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
    if (opts.signal?.aborted) throw abortError();
    if (!finished) throw new Error('Se cortó la conexión con OpenCode.');
    const seconds = Math.max(0.001, (Date.now() - (firstAt || started)) / 1000);
    const completion = tokens.output ?? Math.max(1, Math.round(text.length / 3.5));
    yield {
      type: 'usage',
      usage: {
        promptTokens: tokens.input ?? 0,
        completionTokens: completion,
        ttftMs: (firstAt || Date.now()) - started,
        tokPerSec: completion / seconds,
      },
    };
    yield { type: 'done' };
  } finally {
    opts.signal?.removeEventListener('abort', onAbort);
  }
}
