/**
 * Spec 002, corrección B: Claude Code en el chat general, con la suscripción del usuario. Un proceso por turno dentro del Debian de la
 * app, con la cuenta elegida al escoger Claude Code (Cuenta 1 o 2); la respuesta llega a pedazos. Lo puro está en `claude-local-chat.ts`.
 */
import { addAgentListener, agentSend, agentStart, agentStop, cliInstalled } from '@pyrohorns/llama/src/terminal';
import type { LocalAgentRef } from '@/data/models';
import type { ProviderMessage, StreamEvent, StreamOptions } from '@/providers/types';
import { unloadLlamaModel } from '@/providers/llama';
import { saveSession, sessionOf } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { cuentaDe } from './cuentas-dobles';
import { claudeChatInput, claudeChatProblem, claudeChatScript, claudeFirstPrompt, claudeMissingSession, parseClaudeChatLine, type ClaudeChatLine } from './claude-local-chat';
import { promptFrom } from './local-agents';
import { mensajeDeSalida, murioPorSenal } from './salida-agente';

const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });

type Queued = ClaudeChatLine | { kind: 'exit'; code: number; error?: string };

/** La conversación de Claude Code de cada chat de la app (las dos cuentas comparten el historial: vale con cualquiera). */
const sessionKey = (chat: string) => `chat:${chat}`;

/** Un turno: abre `claude -p`, le escribe el mensaje, lee la respuesta y lo cierra al llegar el resultado. */
export async function* claudeLocalStream(ref: LocalAgentRef, messages: ProviderMessage[], opts: StreamOptions): AsyncIterable<StreamEvent> {
  const slot = cuentaDe(useSettings.getState().cuentaAgente, 'claude');
  if (!cliInstalled('claude')) {
    yield { type: 'error', message: 'Falta Claude Code en Debian: instálalo en Perfil → Inicio de sesión → Claude Code.' };
    return;
  }
  // El modelo GGUF cargado no cabe junto a otro proceso grande: se descarga antes.
  await unloadLlamaModel();
  const chat = opts.conversationId;
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  let retried = false;
  for (;;) {
    const saved = chat ? sessionOf('claude', sessionKey(chat)) : undefined;
    const prompt = saved ? promptFrom(messages) : claudeFirstPrompt(messages);
    if (!prompt.trim()) {
      yield { type: 'error', message: 'No hay nada que enviar.' };
      return;
    }
    const id = `claude:chat:${Date.now()}`;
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
        const parsed = parseClaudeChatLine(e.line);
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
    let streamed = false;
    let again = false;
    let porSenal = false;
    try {
      await agentStart(id, claudeChatScript({ slot, model: ref.model, sessionId: saved, system, deep: opts.deep, webSearch: opts.webSearch }), false);
      if (!agentSend(id, claudeChatInput(prompt))) throw new Error('No se pudo enviar el mensaje a Claude Code.');
      while (!closed || queue.length) {
        if (!queue.length) await new Promise<void>((resolve) => (wake = resolve));
        const item = queue.shift();
        if (!item) continue;
        if (item.kind === 'exit') {
          if (opts.signal?.aborted) throw abortError();
          const why = (item.error ?? '').trim();
          if (saved && !retried && claudeMissingSession(why)) {
            again = true;
            break;
          }
          // P131: Android lo mató antes de contestar nada: se reintenta una vez (con la misma sesión, si la había).
          if (murioPorSenal(item.code) && !streamed && !retried) {
            again = true;
            porSenal = true;
            break;
          }
          throw new Error(murioPorSenal(item.code) ? mensajeDeSalida('Claude Code', item.code, why) : claudeChatProblem(why || `se cerró (código ${item.code}).`, slot));
        }
        if (item.kind === 'init') {
          if (chat && item.sessionId !== saved) saveSession('claude', sessionKey(chat), item.sessionId);
        } else if (item.kind === 'delta') {
          streamed = true;
          text += item.text;
          yield { type: 'token', text: item.text };
        } else if (item.kind === 'thinking') {
          yield { type: 'thinking_delta', text: item.text };
        } else if (item.kind === 'assistant') {
          // Sin pedazos (otra versión de la CLI): el mensaje entero de una vez.
          if (!streamed) {
            text += item.text;
            yield { type: 'token', text: item.text };
          }
        } else if (item.kind === 'result') {
          if (chat && item.sessionId) saveSession('claude', sessionKey(chat), item.sessionId);
          if (!item.ok) {
            // La conversación guardada ya no existe: se olvida y se empieza otra, una sola vez.
            if (saved && !retried && claudeMissingSession(item.text)) {
              again = true;
              break;
            }
            throw new Error(claudeChatProblem(item.text, slot));
          }
          // El texto del resultado es el bueno: los pedazos pueden haber partido una letra acentuada.
          if (item.text && item.text !== text) yield { type: 'text_replace', text: item.text };
          yield { type: 'done' };
          return;
        }
        if (opts.signal?.aborted) throw abortError();
      }
      if (!again) {
        if (opts.signal?.aborted) throw abortError();
        yield { type: 'done' };
        return;
      }
    } finally {
      opts.signal?.removeEventListener('abort', onAbort);
      if (!closed) listener.remove();
      agentStop(id);
    }
    retried = true;
    // La sesión solo se borra si Claude Code dijo que no la conoce; si lo mató Android, se retoma con la misma.
    if (chat && !porSenal) saveSession('claude', sessionKey(chat), null);
  }
}
