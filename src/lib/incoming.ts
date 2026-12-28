/** Recoge lo que otras apps envían a PyroHorns (P28-F5): «Compartir → PyroHorns» y «crear nota». Va al editor, sin guardarse solo. */
import { router } from 'expo-router';
import { parseBankMail } from '@/lib/finanzas';
import { parseIcs, toAgenda } from '@/lib/ics';
import { useChat } from '@/store/chat';
import { diag } from '@/lib/diag-log';
import { incomingScreen, parseIncoming } from '@/lib/incoming-parse';
import { useIncoming } from '@/store/incoming';
import { takeIncoming } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';

/** Si hay algo pendiente, abre una nota nueva con ello (S11: el usuario decide si la guarda). Los registros no llevan el texto (S9). */
export async function checkIncoming(): Promise<void> {
  const incoming = parseIncoming(await takeIncoming());
  if (!incoming) return;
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
  const text = incoming.kind === 'share' || incoming.kind === 'create';
  const bank = text && !!parseBankMail(incoming.text)?.account;
  const screen = incomingScreen(incoming, bank, Date.now());
  if (!screen) return;
  diag('entrante', bank ? 'banco' : incoming.kind, text && !bank ? { caracteres: incoming.text.length } : {});
  if (screen.pathname === '/note') useIncoming.getState().set(incoming.text);
  // Con la intro todavía en pantalla (la app estaba cerrada), al terminar reemplaza con el chat lo que se abra encima, y con ello lo
  // recibido: un enlace compartido se perdía. Se deja anotado y entra desde ahí.
  if (useIncoming.getState().introDone) router.push(screen);
  else useIncoming.setState({ landing: screen });
}
