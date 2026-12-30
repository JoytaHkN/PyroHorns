/**
 * El proveedor de los agentes locales: OpenCode, Antigravity y Claude Code (con la suscripción del usuario) dentro de Debian. Cada uno
 * habla a su manera; esto solo elige por el modelo y deja el resto a `opencode-local.ts`, `agy-local.ts` y `claude-local.ts`.
 */
import { modelById } from '@/data/models';
import { agyStream } from '@/lib/agy-local';
import { claudeLocalStream } from '@/lib/claude-local';
import { openCodeStream } from '@/lib/opencode-local';
import type { ChatProvider, StreamEvent } from './types';

export function createLocalAgentProvider(): ChatProvider {
  return {
    id: 'local-agents',
    async *stream(messages, opts): AsyncIterable<StreamEvent> {
      const ref = modelById(opts.modelId).localAgent;
      if (!ref) throw new Error('Este modelo no es de un agente local.');
      if (ref.runtime === 'opencode') yield* openCodeStream(ref, messages, opts);
      else if (ref.runtime === 'claude') yield* claudeLocalStream(ref, messages, opts);
      else yield* agyStream(ref, messages, opts);
    },
  };
}
