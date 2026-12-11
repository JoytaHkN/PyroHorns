/**
 * Ideas del día (P91): se piden al RSS de Xataka (ya en español) una vez al día (al abrir) o al tocar «Actualizar ideas», y se guardan.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { NEWS_FEED, dayKey, pickIdeas, type DailyIdeas } from '@/lib/daily-ideas';
import { diag } from '@/lib/diag-log';
import { persistStorage } from './storage';

interface IdeasState {
  ideas: DailyIdeas | null;
  busy: boolean;
  /** `force`: «Actualizar ideas». Sin él, solo si aún no hay ideas de hoy. */
  refresh: (force?: boolean) => Promise<void>;
}

export const useIdeas = create<IdeasState>()(
  persist(
    (set, get) => ({
      ideas: null,
      busy: false,
      refresh: async (force = false) => {
        const today = dayKey(new Date());
        if (get().busy || (!force && get().ideas?.day === today)) return;
        set({ busy: true });
        const started = Date.now();
        try {
          // Con tiempo límite: con una red mala no se queda colgada (se usan las ideas de siempre).
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 8000);
          const res = await fetch(NEWS_FEED, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const ideas = pickIdeas(await res.text());
          diag('ideas', 'noticias', { ms: Date.now() - started, ideas: ideas.length });
          if (ideas.length) set({ ideas: { day: today, ideas } });
        } catch (e) {
          diag('ideas', 'fallo', { error: e instanceof Error ? e.name : 'desconocido' });
        } finally {
          set({ busy: false });
        }
      },
    }),
    { name: 'pyrohorns-ideas', storage: persistStorage, version: 2,
      // Las ideas guardadas de Hacker News (en inglés) se descartan.
      migrate: () => ({ ideas: null }), partialize: (s) => ({ ideas: s.ideas }) },
  ),
);
