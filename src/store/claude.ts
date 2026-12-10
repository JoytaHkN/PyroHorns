/** Uso del Taller: límites del plan, gasto por proyecto, actividad por día y los modelos de la cuenta. Se conserva al cerrar. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addResult, mergeLimits, modelsFrom, noSpent, type ClaudeModelInfo, type Limits, type Spent } from '@/lib/claude-usage';
import { dayKey } from '@/lib/calendar';
import { persistStorage } from './storage';

interface State {
  limits: Limits | null;
  models: ClaudeModelInfo[];
  spent: Record<string, Spent>;
  /** Por día: respuestas y dólares. Se guardan las últimas semanas. */
  days: Record<string, { turns: number; cost: number }>;
  take: (path: string, line: Record<string, unknown>) => void;
  forget: (path: string) => void;
}

export const useClaude = create<State>()(
  persist(
    (set) => ({
      limits: null,
      models: [],
      spent: {},
      days: {},
      take: (path, line) => {
        if (line.type === 'rate_limit_event') set((s) => ({ limits: mergeLimits(s.limits, line.rate_limit_info, Date.now()) }));
        else if (line.type === 'control_response') {
          const models = modelsFrom((line.response as { response?: { models?: unknown } } | undefined)?.response?.models);
          if (models.length) set({ models });
        } else if (line.type === 'result')
          set((s) => {
            const before = s.spent[path] ?? noSpent;
            const after = addResult(before, line);
            const key = dayKey(new Date());
            const day = s.days[key] ?? { turns: 0, cost: 0 };
            const days = { ...s.days, [key]: { turns: day.turns + 1, cost: day.cost + after.cost - before.cost } };
            return { spent: { ...s.spent, [path]: after }, days: Object.fromEntries(Object.entries(days).sort().slice(-60)) };
          });
      },
      forget: (path) =>
        set((s) => {
          const spent = { ...s.spent };
          delete spent[path];
          return { spent };
        }),
    }),
    { name: 'pyrohorns-claude', storage: persistStorage, version: 1 },
  ),
);
