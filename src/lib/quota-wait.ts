/**
 * La espera autorizada hasta que vuelva el cupo: alarma a esa hora y la app viva con un aviso. Mientras tanto la lista de espera
 * queda en pausa (sus mensajes fallarían igual).
 */
import { cancelResume, scheduleResume } from '@pyrohorns/llama/src/automations';
import { keepWaiting } from './background';
import { resumeAt } from './claude-usage';
import { diag } from './diag-log';
import { tallerRoute } from './notice-route';
import { projectOf } from './taller-conversaciones';
import { useClaude } from '@/store/claude';
import { useQueue } from '@/store/queue';

const waiting = new Map<string, () => void>();

/** El aviso en primer plano que mantiene la app mientras espera. */
export function holdWait(path: string): void {
  if (waiting.has(path)) return;
  waiting.set(path, keepWaiting('Esperando que vuelva tu cupo de Claude…', tallerRoute(projectOf(path))));
}

export function startWait(path: string, share: boolean): void {
  useClaude.getState().authorize(path, share);
  const paused = useClaude.getState().paused[path];
  if (!paused) return;
  useQueue.getState().pause(`taller:${path}`, true);
  scheduleResume(path, resumeAt(paused), tallerRoute(projectOf(path)));
  holdWait(path);
  diag('taller', 'espera_cupo', { semanal: paused.weekly ? 1 : 0 });
}

export function endWait(path: string): void {
  const had = !!useClaude.getState().paused[path];
  useClaude.getState().unpause(path);
  if (had) {
    cancelResume(path);
    useQueue.getState().pause(`taller:${path}`, false);
  }
  waiting.get(path)?.();
  waiting.delete(path);
}
