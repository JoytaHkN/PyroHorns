/** Los modelos que cada proveedor dijo tener, guardados para que sigan en el selector al reabrir la app. Sin llaves: solo nombres. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CLOUD_MODELS } from '@/data/models';
import type { LiveModel } from '@/lib/cloud-models';
import { persistStorage } from './storage';

interface State {
  byProvider: Record<string, { models: LiveModel[]; at: number }>;
  set: (provider: string, models: LiveModel[]) => void;
}

/** Suma al selector (CLOUD_MODELS) los modelos guardados, sin repetir. */
export function applyLiveModels(byProvider: State['byProvider']): void {
  for (const [provider, { models }] of Object.entries(byProvider)) {
    for (const m of models) {
      const id = `${provider}:${m.apiModel}`;
      if (CLOUD_MODELS.some((x) => x.id === id)) continue;
      const base = CLOUD_MODELS.find((x) => x.cloud?.provider === provider);
      if (!base) continue;
      CLOUD_MODELS.push({ ...base, id, name: m.name, cloud: { provider: provider as never, apiModel: m.apiModel } });
    }
  }
}

export const useLiveModels = create<State>()(
  persist(
    (set) => ({
      byProvider: {},
      set: (provider, models) =>
        set((s) => {
          const byProvider = { ...s.byProvider, [provider]: { models, at: Date.now() } };
          applyLiveModels(byProvider);
          return { byProvider };
        }),
    }),
    { name: 'pyrohorns-live-models', storage: persistStorage, version: 1, onRehydrateStorage: () => (state) => state && applyLiveModels(state.byProvider) },
  ),
);
