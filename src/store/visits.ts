/** Por dónde se ha pasado en el chat, para volver con el gesto «atrás». Solo en memoria. */
import { previous, remember, type Visit } from '@/lib/back-history';
import { useChat } from './chat';

let history: Visit[] = [];

/** Cambiar de conversación porque el usuario lo pidió (menú o «Nueva»). */
export function visit(id: Visit): void {
  history = remember(history, useChat.getState().activeId, id);
  useChat.getState().select(id);
}

/** Vuelve a la anterior; false si no queda ninguna. */
export function visitBack(): boolean {
  const { activeId, conversations, select } = useChat.getState();
  const step = previous(history, activeId, (id) => conversations.some((c) => c.id === id));
  if (!step) return false;
  history = step.rest;
  select(step.to);
  return true;
}
