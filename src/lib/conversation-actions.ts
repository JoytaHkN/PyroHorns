/** Lo que se hace con una conversación entera, desde el menú o su panel. */
import { Share } from 'react-native';
import { asMarkdown } from '@/lib/chat-stats';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

/** Copia hasta el último mensaje, con su habilidad. Devuelve el id de la copia. */
export function forkConversation(id: string): string | null {
  const chat = useChat.getState();
  const last = chat.conversations.find((c) => c.id === id)?.messages.at(-1);
  const fork = last ? chat.branch(id, last.id) : null;
  if (fork) useSettings.getState().claimChatSkill(fork, id);
  return fork;
}

export function shareConversation(id: string): void {
  const conv = useChat.getState().conversations.find((c) => c.id === id);
  if (conv) void Share.share({ message: asMarkdown(conv) }).catch(() => {});
}
