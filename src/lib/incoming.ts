/** Recoge lo que otras apps envían a PyroHorns (P28-F5): «Compartir → PyroHorns» y «crear nota». Va al editor, sin guardarse solo. */
import { router } from 'expo-router';
import { parseBankMail } from '@/lib/finanzas';
import { parseIcs, toAgenda } from '@/lib/ics';
import { useChat } from '@/store/chat';
import { diag } from '@/lib/diag-log';
import { parseIncoming } from '@/lib/incoming-parse';
import { useIncoming } from '@/store/incoming';
import { takeIncoming } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';

/** Si hay algo pendiente, abre una nota nueva con ello (S11: el usuario decide si la guarda). Los registros no llevan el texto (S9). */
export async function checkIncoming(): Promise<void> {
  const incoming = parseIncoming(await takeIncoming());
  if (!incoming) return;
  if (incoming.kind === 'torrent') {
    diag('entrante', 'torrent', {});
    const target = { pathname: '/torrents' as const, params: { enlace: incoming.text, t: String(Date.now()) } };
    if (useIncoming.getState().introDone) router.push(target);
    else useIncoming.setState({ landing: target });
    return;
  }
  if (incoming.kind === 'calendar' || incoming.kind === 'media') {
    diag('entrante', incoming.kind, {});
    const target: { pathname: string; params: Record<string, string> } =
      incoming.kind === 'media'
        ? { pathname: '/transcribir', params: { uri: incoming.text, t: String(Date.now()) } }
        : { pathname: '/calendario', params: { orden: incoming.text, t: String(Date.now()) } };
    // Con la intro todavía en pantalla, el inicio la reemplazaría: se deja anotado y entra desde ahí.
    if (useIncoming.getState().introDone) router.push(target);
    else useIncoming.setState({ landing: target });
    return;
  }
  if (incoming.kind === 'ics') {
    // Un calendario que otra app abrió con PyroHorns: se pregunta antes de importar (S11).
    const events = toAgenda(parseIcs(incoming.text), `archivo:${incoming.text.length}`, Date.now());
    diag('entrante', 'ics', { eventos: events.length });
    if (!events.length) return void Alert.alert('Calendario', 'No encontré eventos en ese archivo.');
    Alert.alert('Importar calendario', `¿Añadir ${events.length} ${events.length === 1 ? 'evento' : 'eventos'} a tu agenda?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Importar',
        onPress: () => {
          events.forEach((e) => useChat.getState().saveEvent(e));
          router.push('/events');
        },
      },
    ]);
    return;
  }
  if (incoming.kind === 'image') {
    // Una imagen compartida va al chat como adjunto (P77); no se envía sola.
    diag('entrante', 'imagen', {});
    useIncoming.getState().setImage({ path: incoming.text, name: incoming.text.split('/').pop() ?? 'imagen' });
    router.navigate('/chat');
    return;
  }
  // Un aviso de un banco conocido va a Finanzas, donde se revisa antes de guardarlo (S11).
  if (parseBankMail(incoming.text)?.account) {
    diag('entrante', 'banco', {});
    const target = { pathname: '/finanzas' as const, params: { correo: incoming.text, t: String(Date.now()) } };
    if (useIncoming.getState().introDone) router.push(target);
    else useIncoming.setState({ landing: target });
    return;
  }
  diag('entrante', incoming.kind, { caracteres: incoming.text.length });
  useIncoming.getState().set(incoming.text);
  router.push({ pathname: '/note', params: { incoming: incoming.kind } });
}
