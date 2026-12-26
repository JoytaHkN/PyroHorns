/** Sincroniza las notas con la nube elegida: baja, cruza, guarda lo nuevo, quita lo borrado allá y sube el resultado. */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { useChat } from '@/store/chat';
import type { AgendaItem } from '@/types/chat';
import { useNotasSync } from '@/store/notas-sync';
import { keepOf } from './keep';
import { clearReminder, syncReminder } from './keep-notice';
import { runJob } from './linux-job';
import { downloadScript, LOCAL_DOWN, LOCAL_UP, mergeNotes, parseRemote, serialize, syncError, uploadScript } from './notas-sync';

let running = false;
export const syncingNotes = () => running;
/** Con «sola», no más seguido que esto. */
export const AUTO_GAP_MS = 10 * 60_000;

export async function syncNotas(): Promise<string> {
  const cfg = useNotasSync.getState();
  if (!cfg.cloud) throw new Error('Elige primero una nube.');
  if (running) throw new Error('Ya se está sincronizando.');
  const state = linuxState('debian');
  if (!state.installed) throw new Error('Hace falta Debian: instálalo en Explorar → Terminal.');
  running = true;
  try {
    const root = `file://${state.workspace}`;
    const down = await runJob(downloadScript(cfg.cloud), false, 'Sincronizando notas…');
    if (down.code !== 0) throw new Error(syncError(down.output));
    const downFile = new File(`${root}/${LOCAL_DOWN}`);
    let remote: AgendaItem[] = [];
    if (downFile.exists) {
      const parsed = parseRemote(await downFile.text());
      if (!parsed) throw new Error('El archivo de la nube no es de PyroHorns: no lo toco.');
      remote = parsed;
    }
    const items = useChat.getState().items;
    const merged = mergeNotes(items, remote, cfg.base);
    for (const note of merged.save) {
      useChat.getState().saveItem(note);
      syncReminder(note);
    }
    for (const id of merged.remove) {
      const old = items.find((i) => i.id === id);
      if (old) clearReminder(old);
      useChat.getState().removeItem(id);
    }
    const upFile = new File(`${root}/${LOCAL_UP}`);
    if (!upFile.exists) upFile.create({ intermediates: true });
    // Completo antes de subirlo: si no, se podía subir una copia a medias de las notas.
    await upFile.write(serialize(merged.all));
    const up = await runJob(uploadScript(cfg.cloud), false, 'Subiendo notas…');
    if (up.code !== 0) throw new Error(syncError(up.output));
    const trashed = merged.all.filter((n) => keepOf(n).trashed).length;
    const report = `${merged.all.length} notas${trashed ? ` (${trashed} en la papelera)` : ''} · ${merged.save.length} bajadas · ${merged.remove.length} quitadas`;
    useNotasSync.getState().set({ base: merged.base, last: Date.now(), report: `${new Date().toLocaleString('es-CL')} · ${report}` });
    return report;
  } finally {
    running = false;
  }
}
