/**
 * Archivado automático de conversaciones (pedido del usuario, comparado con «Archivar chats inactivos» y «Limitar
 * chats activos» de and-code): dos reglas independientes, cada una con su interruptor. Se corre una vez al abrir el
 * chat (chat.tsx), nunca con la app cerrada. La conversación activa nunca se archiva sola, aunque cumpla la regla.
 */
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Archiva lo que corresponda según los ajustes de hoy. Devuelve cuántas conversaciones se archivaron. */
export function sweepAutoArchive(now = Date.now()): number {
  const settings = useSettings.getState();
  const chat = useChat.getState();
  const archived = new Set(settings.archived);
  const toArchive = new Set<string>();

  if (settings.autoArchive) {
    const limit = now - settings.autoArchiveDays * DAY_MS;
    for (const c of chat.conversations) {
      if (c.id !== chat.activeId && !archived.has(c.id) && c.updatedAt < limit) toArchive.add(c.id);
    }
  }

  if (settings.limitActiveChats) {
    const active = chat.conversations
      .filter((c) => c.id !== chat.activeId && !archived.has(c.id) && !toArchive.has(c.id))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    for (const c of active.slice(settings.maxActiveChats)) toArchive.add(c.id);
  }

  for (const id of toArchive) settings.toggleArchived(id);
  return toArchive.size;
}
