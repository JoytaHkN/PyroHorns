/** Revisar sola la materia de Drive: cargando y con wifi (no con datos), a lo sumo cada 12 horas por carpeta. */
import { isCharging, isMetered } from '@pyrohorns/llama';
import { cancelNotice, scheduleNotice } from '@pyrohorns/llama/src/automations';
import { diag } from './diag-log';
import { errorSummary } from './log';
import { syncLink, syncing } from './materia-sync';
import { useMateriaNube } from '@/store/materia-nube';
import { whenReady } from './ready';

export const EVERY_MS = 12 * 3600 * 1000;
const NOTICE = 'materia-drive';

/** ¿Se dan las condiciones para trabajar sola? */
export function conditions(): { ok: boolean; why: string } {
  if (!isCharging()) return { ok: false, why: 'El teléfono no está cargando.' };
  if (isMetered()) return { ok: false, why: 'Hace falta wifi (no datos móviles).' };
  return { ok: true, why: '' };
}

/** Revisa las carpetas que lo piden y llevan más de 12 horas. Devuelve cuántas revisó. */
export async function maybeAutoSync(force = false): Promise<number> {
  if (syncing() || !(await whenReady([useMateriaNube]))) return 0;
  const due = useMateriaNube.getState().links.filter((l) => l.auto && (force || Date.now() - l.last > EVERY_MS));
  if (!due.length || !conditions().ok) return 0;
  const control = new AbortController();
  let n = 0;
  for (const link of due) {
    try {
      const report = await syncLink(link, { status: () => {}, stopped: () => false, signal: control.signal, onCancel: () => {} });
      useMateriaNube.getState().patch(link.id, { report: `${new Date().toLocaleString('es-CL')} (sola)\n${report}` });
      n++;
    } catch (e) {
      useMateriaNube.getState().patch(link.id, { report: `${new Date().toLocaleString('es-CL')} (sola)\nNo se pudo: ${errorSummary(e)}` });
      diag('materia_drive', 'auto_fallo', { error: errorSummary(e) });
    }
  }
  return n;
}

/** El aviso de cada noche (22:00) que invita a dejar el teléfono cargando; solo existe mientras haya una carpeta en automático. */
export function refreshNotice(): void {
  if (!useMateriaNube.getState().links.some((l) => l.auto)) return cancelNotice(NOTICE);
  const at = new Date();
  at.setHours(22, 0, 0, 0);
  if (at.getTime() < Date.now()) at.setDate(at.getDate() + 1);
  scheduleNotice(NOTICE, 'Tu materia', 'Deja el teléfono cargando con wifi: PyroHorns revisa tu Drive y crea material nuevo.', at.getTime(), true, '/materia-drive?auto=1');
}
