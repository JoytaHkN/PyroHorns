/**
 * Antigravity (`agy`) dentro del Debian de la app, sin terminal: una orden corta para sus modelos y un proceso por turno que
 * habla NDJSON (`--output-format stream-json`). El proceso lo lleva el módulo nativo; aquí solo se arma, se lee y se cierra.
 */
import { addAgentListener, agentStart, agentStop, agyHasToken, agyPrepare, cliInstalled } from '@pyrohorns/llama/src/terminal';
import type { LocalAgentRef } from '@/data/models';
import type { ProviderMessage, StreamEvent, StreamOptions } from '@/providers/types';
import { unloadLlamaModel } from '@/providers/llama';
import { saveSession, sessionOf, useLocalAgents } from '@/store/local-agents';
import { mensajeDeSalida } from './salida-agente';
import { useSettings } from '@/store/settings';
import { cuentaDe, slotPrefix } from '@/lib/cuentas-dobles';
import { agyModelId, agyModelsScript, agyTurnScript, parseAgyLine, parseAgyModels, promptFrom, type AgyLine, type AgyModel } from './local-agents';

const MODELS_TIMEOUT_MS = 95_000;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });

let agyTail: Promise<void> = Promise.resolve();

/**
 * Solo un proceso de Antigravity a la vez: dos dentro de PRoot se quedan colgados esperándose. Devuelve la función
 * que lo suelta (siempre en un `finally`).
 */
export async function acquireAgy(maxWaitMs?: number): Promise<() => void> {
  let release!: () => void;
  const mine = new Promise<void>((resolve) => (release = resolve));
  const previous = agyTail;
  agyTail = previous.then(() => mine);
  if (maxWaitMs === undefined) {
    await previous;
    return release;
  }
  // Con tope (el inicio de sesión): si el dueño anterior no suelta a tiempo, se avisa en vez de esperar para siempre. El turno se
  // suelta cuando el otro termine, para que la cola de los demás no se rompa.
  const free = await Promise.race([previous.then(() => true), delay(maxWaitMs).then(() => false)]);
  if (!free) {
    void previous.then(release);
    throw new AgyBusyError();
  }
  return release;
}

/** Otro proceso de Antigravity sigue trabajando y no soltó el turno a tiempo. */
export class AgyBusyError extends Error {
  constructor() {
    super('Antigravity está ocupado con otra tarea.');
    this.name = 'AgyBusyError';
  }
}

/**
 * Los modelos de la cuenta, en una orden sin terminal. Vacío si falta `agy`, no hay sesión o la sonda falla o tarda:
 * es una lista, no un error que deba romper el selector.
 */
export async function listAgyModels(): Promise<AgyModel[]> {
  if (!cliInstalled('agy') || !agyHasToken()) return [];
  agyPrepare('/workspace');
  const release = await acquireAgy();
  const id = `agy:probe:${Date.now()}`;
  const lines: string[] = [];
  let code: number | null = null;
  let wake: (() => void) | null = null;
  const listener = addAgentListener((e) => {
    if (e.id !== id) return;
    if (e.line !== undefined) {
      lines.push(e.line);
      return;
    }
    code = e.exit ?? 1;
    listener.remove();
    wake?.();
    wake = null;
  });
  try {
    // El nativo espera a que la sonda termine (hasta 90 s); el tope de aquí solo evita quedarse colgado.
    await Promise.race([agentStart(id, agyModelsScript(), false), delay(MODELS_TIMEOUT_MS)]);
    if (code === null) await Promise.race([new Promise<void>((resolve) => (wake = resolve)), delay(3000)]);
  } catch {
    listener.remove();
    release();
    return [];
  }
  if (code === null) {
    agentStop(id);
    listener.remove();
    release();
    return [];
  }
  release();
  return code === 0 ? parseAgyModels(lines.join('\n')) : [];
}

/** Pregunta los modelos y los guarda para el selector. */
export async function refreshAgyModels(): Promise<AgyModel[]> {
  const models = await listAgyModels();
  useLocalAgents.getState().setAgy(models.map((m) => ({ id: agyModelId(m.slug), name: m.label, technical: m.slug, thinking: true })));
  return models;
}

type Queued = AgyLine | { kind: 'exit'; code: number; error?: string };

/**
 * Un turno de Antigravity: el proceso se abre, se leen sus líneas y se cierra al llegar al resultado. La conversación
 * (el id que imprime la CLI) se guarda por chat para retomarla en el mensaje siguiente.
 */
export async function* agyStream(ref: LocalAgentRef, messages: ProviderMessage[], opts: StreamOptions): AsyncIterable<StreamEvent> {
  // El modelo GGUF cargado no cabe junto a otro proceso grande: se descarga antes.
  await unloadLlamaModel();
  agyPrepare('/workspace');
  const release = await acquireAgy();
  const prompt = promptFrom(messages);
  if (!prompt.trim()) {
    yield { type: 'error', message: 'No hay nada que enviar.' };
    return;
  }
  const chat = opts.conversationId;
  // Spec 002: la cuenta elegida para Antigravity; su conversación se guarda aparte con la de la terminal.
  const slot = cuentaDe(useSettings.getState().cuentaAgente, 'antigravity');
  const chatKey = chat && slot === 'terminal' ? `${chat}:terminal` : chat;
  const saved = chatKey ? sessionOf('agy', chatKey) : undefined;
  const id = `agy:chat:${Date.now()}`;
  const queue: Queued[] = [];
  let closed = false;
  let wake: (() => void) | null = null;
  const push = (item: Queued) => {
    queue.push(item);
    wake?.();
    wake = null;
  };
  const listener = addAgentListener((e) => {
    if (e.id !== id) return;
    if (e.line !== undefined) {
      const parsed = parseAgyLine(e.line);
      if (parsed) push(parsed);
      return;
    }
    push({ kind: 'exit', code: e.exit ?? 1, ...(e.error ? { error: e.error } : {}) });
    listener.remove();
    closed = true;
    wake?.();
    wake = null;
  });
  const onAbort = () => agentStop(id);
  opts.signal?.addEventListener('abort', onAbort, { once: true });
  let text = '';
  try {
    await agentStart(id, slotPrefix('antigravity', slot) + agyTurnScript({ prompt, model: ref.model, conversationId: saved, access: 'plan' }), false);
    while (!closed || queue.length) {
      if (!queue.length) await new Promise<void>((resolve) => (wake = resolve));
      const item = queue.shift()!;
      if (item.kind === 'exit') {
        if (opts.signal?.aborted) throw abortError();
        if (item.code !== 0) throw new Error(mensajeDeSalida('Antigravity', item.code, item.error));
        break;
      }
      if (item.conversationId && chatKey && item.conversationId !== saved) saveSession('agy', chatKey, item.conversationId);
      if (item.kind === 'text' && item.text) {
        text += item.text;
        yield { type: 'token', text: item.text };
      } else if (item.kind === 'result') {
        const status = item.result?.status;
        if (status && status !== 'SUCCESS') throw new Error(item.result?.error ?? 'Antigravity no pudo responder.');
        // El texto del resultado es el bueno: los pedazos pueden haber partido una letra acentuada.
        const final = item.result?.text;
        if (final && final !== text) yield { type: 'text_replace', text: final };
        yield { type: 'done' };
        return;
      }
      if (opts.signal?.aborted) throw abortError();
    }
    if (opts.signal?.aborted) throw abortError();
    yield { type: 'done' };
  } finally {
    opts.signal?.removeEventListener('abort', onAbort);
    agentStop(id);
    release();
  }
}
