/** Lo que expo-router consulta antes de seguir un enlace que llega de fuera. */
import { isAppLink, linkText } from '@/lib/links';
import { useIncoming } from '@/store/incoming';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  if (!isAppLink(path)) return path;
  const text = linkText(path);
  if (text) useIncoming.getState().setDraft(text);
  // Al arrancar se pasa por el inicio de siempre, que lleva al chat.
  return initial ? '/' : '/chat';
}
