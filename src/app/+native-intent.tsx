/** Lo que expo-router consulta antes de seguir un enlace que llega de fuera. */
import { systemLink } from '@/lib/links';
import { useIncoming } from '@/store/incoming';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  const { go, draft } = systemLink(path, initial);
  if (draft) useIncoming.getState().setDraft(draft);
  // Al arrancar se pasa por el inicio de siempre, que lleva al chat.
  return go;
}
