/** Estado de «Instalar todo»: una cola de pasos que sigue aunque se salga de la pantalla; un fallo no detiene el resto. */
import { create } from 'zustand';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { isInstalled, runStep } from '@/lib/instalar-run';
import { planFor, type Step, type StepState, type Tier } from '@/lib/instalar-todo';
import { errorSummary } from '@/lib/log';

interface State {
  states: Record<string, StepState>;
  errors: Record<string, string>;
  note: string;
  running: boolean;
  tier: Tier | null;
  refresh: (steps: Step[]) => Promise<void>;
  start: (tier: Tier) => Promise<void>;
  stop: () => void;
}

let cancelled = false;

export const useInstalar = create<State>()((set, get) => ({
  states: {},
  errors: {},
  note: '',
  running: false,
  tier: null,
  refresh: async (steps) => {
    const next: Record<string, StepState> = {};
    for (const s of steps) {
      const current = get().states[s.id];
      next[s.id] = current === 'running' ? 'running' : (await isInstalled(s)) ? 'done' : 'pending';
    }
    set((st) => ({ states: { ...st.states, ...next } }));
  },
  stop: () => {
    cancelled = true;
  },
  start: async (tier) => {
    if (get().running) return;
    cancelled = false;
    const steps = planFor(tier);
    set({ running: true, tier, errors: {}, note: '' });
    const finish = keepWorking(`Instalando: ${steps.length} pasos`, '');
    const put = (id: string, state: StepState) => set((st) => ({ states: { ...st.states, [id]: state } }));
    try {
      for (const step of steps) {
        if (cancelled) break;
        if (await isInstalled(step)) {
          put(step.id, 'done');
          continue;
        }
        put(step.id, 'running');
        set({ note: step.label });
        try {
          await runStep(step, (text) => set({ note: `${step.label}: ${text}` }));
          const ok = await isInstalled(step);
          put(step.id, ok ? 'done' : 'failed');
          if (!ok) set((st) => ({ errors: { ...st.errors, [step.id]: 'Terminó, pero no se comprueba como instalado.' } }));
          diag('instalar', ok ? 'paso_ok' : 'paso_sin_comprobar', { id: step.id });
        } catch (e) {
          put(step.id, 'failed');
          set((st) => ({ errors: { ...st.errors, [step.id]: errorSummary(e) } }));
          diag('instalar', 'paso_fallo', { id: step.id, error: errorSummary(e) });
        }
      }
    } finally {
      set({ running: false, note: '' });
      finish();
    }
  },
}));
