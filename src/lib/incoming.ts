/** Recoge lo que otras apps envían a PyroHorns (P28-F5): «Compartir → PyroHorns» y «crear nota». Va al editor, sin guardarse solo. */
import { router } from 'expo-router';
import { diag } from '@/lib/diag-log';
import { parseIncoming } from '@/lib/incoming-parse';
import { useIncoming } from '@/store/incoming';
import { takeIncoming } from '@pyrohorns/llama';

/** Si hay algo pendiente, abre una nota nueva con ello (S11: el usuario decide si la guarda). Los registros no llevan el texto (S9). */
export function checkIncoming(): void {
  const incoming = parseIncoming(takeIncoming());
  if (!incoming) return;
  if (incoming.kind === 'image') {
    // Una imagen compartida va al chat como adjunto (P77); no se envía sola.
    diag('entrante', 'imagen', {});
    useIncoming.getState().setImage({ path: incoming.text, name: incoming.text.split('/').pop() ?? 'imagen' });
    router.navigate('/chat');
    return;
  }
  diag('entrante', incoming.kind, { caracteres: incoming.text.length });
  useIncoming.getState().set(incoming.text);
  router.push({ pathname: '/note', params: { incoming: incoming.kind } });
}
