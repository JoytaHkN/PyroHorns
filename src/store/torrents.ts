/** La lista de torrents (esperando, bajando, listos). Sin cifrar: son nombres y enlaces. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Item, Source } from '@/lib/torrents';
import { persistStorage } from './storage';

interface State {
  items: Item[];
  add: (sources: Source[]) => number;
  patch: (id: string, change: Partial<Item>) => void;
  remove: (id: string) => void;
  clearDone: () => void;
}

export const useTorrents = create<State>()(
  persist(
    (set, get) => ({
      items: [],
      add: (sources) => {
        const known = new Set(get().items.map((i) => i.uri));
        const fresh = sources.filter((s, i) => !known.has(s.uri) && sources.findIndex((o) => o.uri === s.uri) === i);
        set((s) => ({
          items: [...s.items, ...fresh.map((f, n): Item => ({ ...f, id: `${Date.now()}-${n}`, state: 'espera', percent: 0, info: '', at: Date.now() }))],
        }));
        return fresh.length;
      },
      patch: (id, change) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...change } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      clearDone: () => set((s) => ({ items: s.items.filter((i) => i.state !== 'listo') })),
    }),
    {
      name: 'pyrohorns-torrents',
      storage: persistStorage,
      version: 1,
      // Si la app se cerró bajando, vuelve a la espera (aria2 retoma lo ya bajado).
      merge: (saved, current) => {
        const items = ((saved as Partial<State> | undefined)?.items ?? []).map((i) => (i.state === 'bajando' ? { ...i, state: 'espera' as const, info: 'Se retoma' } : i));
        return { ...current, items };
      },
    },
  ),
);
