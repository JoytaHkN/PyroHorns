/**
 * Relevo entre agentes (P104): lo que la app sabe del cupo de los agentes del Taller y debe recordar al cerrarse. Hasta cuándo
 * consta agotado cada uno (el aviso de Antigravity dice «Resets in 166h…»: una semana) y el último uso que publicó Codex.
 * Al abrir la app, lo agotado se vuelve a anotar en el SMO (`quotaManager`), que es quien lo consulta.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CodexUsage } from '@/lib/smo/agent-relief';
import { quotaManager } from '@/lib/smo/quota';
import { persistStorage } from './storage';

interface State {
  /** Clave de cupo (`AGENT_QUOTA_PROVIDER` o el proveedor de la Nube) → hasta cuándo (ms). */
  until: Record<string, number>;
  codex: CodexUsage | null;
  mark: (key: string, untilMs: number) => void;
  forget: (key: string) => void;
  setCodex: (usage: CodexUsage | null) => void;
}

/** Sin lo que ya volvió. */
const live = (until: Record<string, number>, now: number): Record<string, number> =>
  Object.fromEntries(Object.entries(until).filter(([, ms]) => typeof ms === 'number' && ms > now));

export const useAgentCupo = create<State>()(
  persist(
    (set) => ({
      until: {},
      codex: null,
      mark: (key, untilMs) => {
        if (untilMs <= Date.now()) return;
        quotaManager.markExhausted(key, untilMs);
        set((s) => ({ until: live({ ...s.until, [key]: untilMs }, Date.now()) }));
      },
      forget: (key) => {
        quotaManager.unmarkExhausted(key);
        set((s) => {
          const until = { ...s.until };
          delete until[key];
          return { until };
        });
      },
      setCodex: (codex) => set({ codex }),
    }),
    {
      name: 'pyrohorns-agent-cupo',
      storage: persistStorage,
      version: 1,
      partialize: (s) => ({ until: s.until, codex: s.codex }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        for (const [key, ms] of Object.entries(live(state.until ?? {}, Date.now()))) quotaManager.markExhausted(key, ms);
      },
    },
  ),
);
