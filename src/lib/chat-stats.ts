/** Lo que dicen las conversaciones sobre el uso de los modelos, y la conversación como texto para compartirla. Puro. */
import type { Conversation } from '@/types/chat';

export interface ChatStats {
  answers: number;
  /** Tokens por segundo de media, o null si no hay medidas. */
  speed: number | null;
  /** [modelo, respuestas], de más a menos usado. */
  byModel: [string, number][];
}

export function chatStats(conversations: Conversation[], since = 0): ChatStats {
  const models = new Map<string, number>();
  let answers = 0;
  let speed = 0;
  let measured = 0;
  for (const c of conversations)
    for (const m of c.messages) {
      if (m.role !== 'assistant' || !m.modelId || m.createdAt < since) continue;
      answers++;
      models.set(m.modelId, (models.get(m.modelId) ?? 0) + 1);
      if (m.usage?.tokPerSec) {
        speed += m.usage.tokPerSec;
        measured++;
      }
    }
  return { answers, speed: measured ? speed / measured : null, byModel: [...models].sort((a, b) => b[1] - a[1]) };
}

export const asMarkdown = (c: Pick<Conversation, 'title' | 'messages'>): string =>
  [`# ${c.title}`, ...c.messages.filter((m) => m.content.trim()).map((m) => `**${m.role === 'user' ? 'Yo' : 'PyroHorns'}:**\n${m.content.trim()}`)].join('\n\n');

/** Cuántos intercambios más caben antes de que se empiece a recortar, según lo que ocupan los de esta conversación. */
export function turnsLeft(used: number, total: number, messages: number): number | null {
  if (messages < 2 || used <= 0) return null;
  const perTurn = used / (messages / 2);
  return Math.max(0, Math.floor((total * 0.75 - used) / perTurn));
}
