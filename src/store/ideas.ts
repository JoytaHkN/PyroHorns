/**
 * Ideas del día (P91): se piden a la portada de Hacker News una vez al día (al abrir) o al tocar «Actualizar ideas», y se
 * guardan. Si el modelo del modo ya está cargado, las pasa a español; si no, quedan con el titular original.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { contextTokens, modelById } from '@/data/models';
import { HN_FRONT, cleanIdea, dayKey, pickIdeas, rewritePrompt, type DailyIdeas } from '@/lib/daily-ideas';
import { diag } from '@/lib/diag-log';
import { currentAgent, shortAnswer } from '@/lib/engine';
import { isLoadedLlama } from '@/providers/llama';
import { useSettings } from './settings';
import { persistStorage } from './storage';

interface IdeasState {
  ideas: DailyIdeas | null;
  busy: boolean;
  /** `force`: «Actualizar ideas». Sin él, solo si aún no hay ideas de hoy. */
  refresh: (force?: boolean) => Promise<void>;
  /** Pasa a español las que aún tienen el titular original (solo si el modelo ya está cargado: no carga nada). */
  translate: () => Promise<void>;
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
          const res = await fetch(HN_FRONT, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const ideas = pickIdeas(await res.json());
          diag('ideas', 'portada', { ms: Date.now() - started, ideas: ideas.length });
          if (ideas.length) set({ ideas: { day: today, ideas } });
        } catch (e) {
          diag('ideas', 'fallo', { error: e instanceof Error ? e.name : 'desconocido' });
        } finally {
          set({ busy: false });
        }
        void get().translate();
      },
      translate: async () => {
        const agent = currentAgent();
        const model = modelById(agent.modelId);
        if (model.cloud || !isLoadedLlama(model.id, contextTokens(model, agent.deep, useSettings.getState().shortContext))) return;
        const current = get().ideas;
        if (!current) return;
        for (let i = 0; i < current.ideas.length; i++) {
          const idea = get().ideas?.ideas[i];
          if (!idea || !idea.text.startsWith('Hoy en tecnología:')) continue;
          try {
            const text = cleanIdea((await shortAnswer(rewritePrompt(idea.title), 70, undefined, true)) ?? '');
            if (!text) continue;
            const now = get().ideas;
            if (!now || now.day !== current.day) return;
            set({ ideas: { ...now, ideas: now.ideas.map((x, j) => (j === i ? { ...x, text } : x)) } });
          } catch {
            return; // el modelo está ocupado o falló: queda el titular original
          }
        }
      },
    }),
    { name: 'pyrohorns-ideas', storage: persistStorage, version: 1, partialize: (s) => ({ ideas: s.ideas }) },
  ),
);
