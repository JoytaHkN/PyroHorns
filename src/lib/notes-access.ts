/** Lo que el asistente puede leer de las notas: nada de la papelera y, con el bloqueo puesto y sin desbloquear, nada. */
import type { AgendaItem } from '@/types/chat';
import { useNotesGate, useNotesLock } from '@/store/notes-lock';
import { keepOf } from './keep';

export const LOCKED_MESSAGE = 'Tus notas están bloqueadas: ábrelas con tu PIN o tu huella en Notas y vuelve a preguntar.';

/** `null` si están bloqueadas; si no, las notas sin las que están en la papelera. */
export function notesForAssistant(items: AgendaItem[]): AgendaItem[] | null {
  if (useNotesLock.getState().enabled && !useNotesGate.getState().unlocked) return null;
  return items.filter((i) => i.kind !== 'note' || !keepOf(i).trashed);
}
