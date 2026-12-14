/** El aviso de una nota con recordatorio: se programa al ponerlo y se quita al borrar, archivar o cambiar la hora. */
import { cancelNotice, scheduleNotice } from '@pyrohorns/llama/src/automations';
import { Platform } from 'react-native';
import { useNotesLock } from '@/store/notes-lock';
import { keepOf } from './keep';
import { noteTitle } from './notes';
import type { AgendaItem } from '@/types/chat';

const idOf = (note: AgendaItem) => `nota-${note.id}`;

/** Deja programado (o quita) el aviso según lo que tenga la nota. */
export function syncReminder(note: AgendaItem, now = Date.now()): void {
  if (Platform.OS !== 'android') return;
  const k = keepOf(note);
  if (k.remind && k.remind > now && !k.trashed && !k.archived) {
    scheduleNotice(idOf(note), 'Nota', // Con el bloqueo puesto, el aviso (visible en la pantalla de bloqueo del teléfono) no cuenta de qué trata la nota.
      useNotesLock.getState().enabled ? 'Tienes una nota con recordatorio' : noteTitle(note) || 'Tienes una nota con recordatorio', k.remind, false, `/note?id=${note.id}`);
  } else {
    cancelNotice(idOf(note));
  }
}

export const clearReminder = (note: AgendaItem): void => {
  if (Platform.OS === 'android') cancelNotice(idOf(note));
};
