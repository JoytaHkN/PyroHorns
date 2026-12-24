/**
 * Agente en la nube compatible con la API de OpenAI (F6 adelantada a petición del usuario, 2026-11-25).
 * Usa la clave del propio usuario (S5-B). Los mensajes de la conversación salen del teléfono hacia el proveedor.
 * Ni la clave ni el contenido se escriben en registros ni en mensajes de error (S9).
 */
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { MY_PC } from '@/data/my-pc';
import { modelById, type CloudProviderId } from '@/data/models';
import { estimateTokens } from '@/lib/context';
import { resolveCloudApiModel } from '@/lib/claude-router';
import { ThinkSplitter } from '@/lib/think-parser';
import { quotaManager } from '@/lib/smo/quota';
import { availabilityMonitor } from '@/lib/smo/availability';
import { usageAnalytics } from '@/lib/smo/analytics';
import { notificationManager } from '@/lib/smo/notifications';
import type { ChatProvider, ProviderMessage, StreamEvent, StreamOptions } from './types';

/** Ruta de chat, nombre y si necesita clave, por empresa. */
export const CLOUD_PROVIDERS: Record<string, { name: string; chatUrl: string; keyPage: string; keyless: boolean }> = Object.fromEntries(
  [...CLOUD_COMPANIES, MY_PC].map((c) => [c.id, { name: c.name, chatUrl: c.chatUrl, keyPage: c.keyPage, keyless: c.keyless }]),
);

export class CloudError extends Error {
  override name = 'CloudError';
}

/** Lo que devuelve fetch en producción (`Headers`); las pruebas usan un diccionario. */
type HeadersLike = { forEach(cb: (value: string, key: string) => void): void };

/** Cabeceras como diccionario con claves en minúsculas, que es lo que lee el gestor de cuotas. */
export function headersToRecord(h: Record<string, string> | HeadersLike): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof (h as HeadersLike).forEach === 'function') (h as HeadersLike).forEach((value, key) => { out[key.toLowerCase()] = value; });
  else for (const [key, value] of Object.entries(h as Record<string, string>)) out[key.toLowerCase()] = String(value);
  return out;
}

export type CloudFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; headers?: Record<string, string> | HeadersLike; body: ReadableStream<Uint8Array> | null }>;

const MAX_ANSWER_TOKENS = 4096;

/** Un mensaje en el formato de la API: si trae imágenes (data:…;base64), el contenido va en partes de texto e imagen. */
export function wireMessage({ role, content, attachments }: ProviderMessage) {
  const images = (attachments ?? []).filter((a) => a.kind === 'image' && a.uri.startsWith('data:'));
  if (!images.length) return { role, content };
  return { role, content: [{ type: 'text', text: content }, ...images.map((a) => ({ type: 'image_url', image_url: { url: a.uri } }))] };
}

function statusMessage(status: number, provider: string): string {
  if (status === 401 || status === 403) return `La clave de ${provider} no es válida o no tiene acceso a este modelo.`;
  if (status === 402) return `${provider} indica que la cuenta no tiene saldo para este modelo.`;
  if (status === 404 || status === 410) return `${provider} ya no ofrece este modelo. Elige otro.`;
  if (status === 429) return `Alcanzaste el límite de uso de ${provider}. Prueba más tarde o con otro modelo.`;
  return `${provider} respondió con el error ${status}.`;
}

interface Chunk {
  choices?: { delta?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  error?: unknown;
}

/** Cuántas veces se vuelve a intentar si se corta la conexión. */
const RETRIES = 2;
const CONTINUE = 'Se cortó la conexión. Continúa exactamente donde quedaste, sin repetir nada y sin comentarlo.';

export function createCloudProvider(
  fetcher: CloudFetch,
  getKey: (p: CloudProviderId) => Promise<string | null>,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): ChatProvider {
  return {
    id: 'cloud',
    async *stream(messages: ProviderMessage[], opts: StreamOptions): AsyncIterable<StreamEvent> {
      const cloudRaw = modelById(opts.modelId).cloud;
      if (!cloudRaw) throw new CloudError('Este modelo no es de la nube.');
      // «Claude · automático»: recién aquí, con el último mensaje del usuario a mano, se decide Haiku/Sonnet/Opus.
      const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
      const cloud = { ...cloudRaw, apiModel: resolveCloudApiModel(cloudRaw.provider, cloudRaw.apiModel, lastUser) };
      const provider = CLOUD_PROVIDERS[cloud.provider];
      if (!provider) throw new CloudError('Esta empresa no está en el catálogo de la nube.');
      const key = provider.keyless ? null : await getKey(cloud.provider);
      if (!provider.keyless && !key) throw new CloudError(`Falta la clave de ${provider.name}. Añádela en Perfil → Agente en la nube.`);

      const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
      const started = Date.now();
      const splitter = new ThinkSplitter();
      let first = 0;
      let answer = '';
      let usage: Chunk['usage'] = null;
      const parts = function* (text: string): Generator<StreamEvent> {
        for (const p of splitter.push(text)) {
          yield p.kind === 'thinking' ? { type: 'thinking_delta', text: p.text } : { type: 'token', text: p.text };
        }
      };
      // El motor del propio PC no se reintenta: si no contesta, es que no está encendido.
      const tries = cloud.provider === MY_PC.id ? 0 : RETRIES;
      for (let attempt = 0; ; attempt++) {
        if (attempt) await wait(1000 * attempt);
        if (opts.signal?.aborted) throw abortError();
        // Si ya había llegado parte de la respuesta, se pide seguir desde ahí.
        const sent = answer
          ? [...messages, { role: 'assistant' as const, content: answer }, { role: 'user' as const, content: CONTINUE }]
          : messages;
        let res;
        try {
          res = await fetcher(provider.chatUrl, {
            method: 'POST',
            headers: {
              ...(key ? { Authorization: `Bearer ${key}` } : {}),
              'Content-Type': 'application/json',
              Accept: 'text/event-stream',
            },
            body: JSON.stringify({
              model: cloud.apiModel,
              messages: sent.map(wireMessage),
              stream: true,
              max_tokens: opts.maxTokens ?? MAX_ANSWER_TOKENS,
              // Los Claude actuales responden con error 400 a cualquier temperatura que no sea la suya (documentación de
              // Anthropic, 2026-12-10): con ella ninguno contestaba.
              ...(cloud.provider === 'anthropic' ? {} : { temperature: 0.6 }),
            }),
            ...(opts.signal ? { signal: opts.signal } : {}),
          });
        } catch {
          if (opts.signal?.aborted) throw abortError();
          if (attempt < tries) continue;
          throw new CloudError(cloud.provider === MY_PC.id ? 'No hay motor en marcha: abre «Mi PC» y elige un modelo.' : `No se pudo conectar con ${provider.name}. Revisa la conexión.`);
        }
        if (res.headers) {
          quotaManager.updateFromHeaders(cloud.provider, headersToRecord(res.headers));
          quotaManager.checkThresholds(cloud.provider);
        }
        if (!res.ok) {
          quotaManager.recordError(cloud.provider, res.status);
          availabilityMonitor.recordFailure(cloud.provider);
          notificationManager.providerError(provider.name, statusMessage(res.status, provider.name));
          throw new CloudError(statusMessage(res.status, provider.name));
        }
        if (!res.body) throw new CloudError(`${provider.name} no envió respuesta.`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let pending = '';
        let finished = false;
        try {
          while (!finished) {
            const { value, done } = await reader.read();
            if (opts.signal?.aborted) throw abortError();
            pending += done ? '\n' : decoder.decode(value, { stream: true });
            const lines = pending.split('\n');
            pending = lines.pop() ?? '';
            for (const line of lines) {
              const data = line.startsWith('data:') ? line.slice(5).trim() : '';
              if (!data) continue;
              if (data === '[DONE]') {
                finished = true;
                break;
              }
              let chunk: Chunk;
              try {
                chunk = JSON.parse(data) as Chunk;
              } catch {
                continue;
              }
              if (chunk.error) throw new CloudError(`${provider.name} cortó la respuesta con un error.`);
              if (chunk.usage) usage = chunk.usage;
              const delta = chunk.choices?.[0]?.delta;
              const reasoning = delta?.reasoning_content ?? delta?.reasoning;
              if (reasoning) {
                first ||= Date.now();
                yield { type: 'thinking_delta', text: reasoning };
              }
              if (delta?.content) {
                first ||= Date.now();
                answer += delta.content;
                yield* parts(delta.content);
              }
            }
            if (done) break;
          }
          break;
        } catch (e) {
          if (opts.signal?.aborted) throw abortError();
          if (e instanceof CloudError) throw e;
          if (attempt >= tries) throw new CloudError(`Se cortó la conexión con ${provider.name}.`);
        } finally {
          reader.cancel().catch(() => {});
        }
      }
      for (const p of splitter.flush()) {
        yield p.kind === 'thinking' ? { type: 'thinking_delta', text: p.text } : { type: 'token', text: p.text };
      }
      quotaManager.recordSuccess(cloud.provider);
      availabilityMonitor.recordSuccess(cloud.provider);
      if (!answer.trim()) throw new CloudError(`${provider.name} no devolvió texto.`);
      const completionTokens = usage?.completion_tokens ?? estimateTokens(answer);
      const promptTokens = usage?.prompt_tokens ?? messages.reduce((n, m) => n + estimateTokens(m.content), 0);
      usageAnalytics.record({ agent: 'chat', provider: cloud.provider, model: opts.modelId, projectPath: null, inputTokens: promptTokens, outputTokens: completionTokens, estimatedCostUsd: null, reservationId: null, durationMs: Date.now() - started, result: 'ok' });
      const seconds = Math.max(0.001, (Date.now() - (first || started)) / 1000);
      yield {
        type: 'usage',
        usage: {
          promptTokens: usage?.prompt_tokens ?? messages.reduce((n, m) => n + estimateTokens(m.content), 0),
          completionTokens,
          ttftMs: (first || Date.now()) - started,
          tokPerSec: completionTokens / seconds,
        },
      };
      yield { type: 'done' };
    },
  };
}
