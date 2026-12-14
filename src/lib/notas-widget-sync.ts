/** Mantiene al día el widget de notas de la pantalla de inicio: se actualiza cuando cambian las notas o el bloqueo. */
import { setNotesWidget } from '@pyrohorns/llama/src/automations';
import { Platform } from 'react-native';
import { useChat } from '@/store/chat';
import { useNotesLock } from '@/store/notes-lock';
import { widgetData } from './notas-widget';

const push = () => setNotesWidget(widgetData(useChat.getState().items, useNotesLock.getState().enabled));

/** Empieza a vigilar; devuelve cómo dejar de hacerlo. */
export function watchNotesWidget(): () => void {
  if (Platform.OS !== 'android') return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const later = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(push, 800);
  };
  push();
  const a = useChat.subscribe((s, prev) => s.items !== prev.items && later());
  const b = useNotesLock.subscribe((s, prev) => s.enabled !== prev.enabled && later());
  return () => {
    if (timer) clearTimeout(timer);
    a();
    b();
  };
}
