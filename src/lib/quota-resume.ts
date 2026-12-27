/** Sigue el trabajo del Taller cuando vuelve el cupo, si se autorizó. */
import { addResumeListener } from '@pyrohorns/llama/src/automations';
import { AppState } from 'react-native';
import { RESUME_MESSAGE, resumeAt } from './claude-usage';
import { diag } from './diag-log';
import { dueResumes } from './quota-due';
import { holdWait } from './quota-wait';
import { useAgent } from '@/store/agent';
import { useClaude } from '@/store/claude';

export function resumeDue(): void {
  for (const { path, share } of dueResumes(useClaude.getState().paused, Date.now())) {
    diag('taller', 'reanuda', {});
    // `send` anula la espera (alarma, aviso y pausa de la lista).
    // «seguir»: con un Método de proyecto en curso va con su fase, pero no empieza uno.
    useAgent.getState().send(path, RESUME_MESSAGE, share, 'seguir');
  }
}

/** Mientras la app esté abierta: la alarma, volver a ella y, delante, un reloj. */
export function watchResumes(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const arm = () => {
    if (timer) clearTimeout(timer);
    const next = Object.values(useClaude.getState().paused).filter((p) => p.authorized).map(resumeAt);
    if (next.length) timer = setTimeout(check, Math.max(1000, Math.min(...next) - Date.now()));
  };
  const check = () => {
    resumeDue();
    // Si Android reinició la app, el aviso de espera hay que ponerlo otra vez.
    for (const [path, p] of Object.entries(useClaude.getState().paused)) if (p.authorized) holdWait(path);
    arm();
  };
  const unsubscribe = useClaude.subscribe((s, before) => s.paused !== before.paused && arm());
  const resume = addResumeListener(check);
  const state = AppState.addEventListener('change', (s) => s === 'active' && check());
  if (useClaude.persist.hasHydrated()) check();
  const hydrated = useClaude.persist.onFinishHydration(check);
  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
    resume.remove();
    state.remove();
    hydrated();
  };
}
