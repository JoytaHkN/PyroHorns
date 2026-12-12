/** Lo que Transmitir recuerda: el historial con el punto donde ibas y los favoritos (como los de PlayBridge). Sin cifrar: son nombres y enlaces. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Progress, QueueItem } from '@/lib/stream';
import { persistStorage } from './storage';

export interface HistoryEntry extends QueueItem, Progress {
  at: number;
}

interface State {
  history: HistoryEntry[];
  favorites: QueueItem[];
  /** Anota que se empezó a ver algo (sube al primer lugar del historial). */
  seen: (item: QueueItem) => void;
  /** Guarda en qué segundo va. */
  progress: (uri: string, position: number, duration: number) => void;
  toggleFavorite: (item: QueueItem) => void;
  forget: (uri: string) => void;
  clearHistory: () => void;
}

/** Tope del historial. */
export const MAX_HISTORY = 60;

export const useCastLibrary = create<State>()(
  persist(
    (set) => ({
      history: [],
      favorites: [],
      seen: (item) =>
        set((s) => {
          const before = s.history.find((h) => h.uri === item.uri);
          const entry: HistoryEntry = { ...item, at: Date.now(), position: before?.position ?? 0, duration: before?.duration ?? 0 };
          return { history: [entry, ...s.history.filter((h) => h.uri !== item.uri)].slice(0, MAX_HISTORY) };
        }),
      progress: (uri, position, duration) =>
        set((s) => ({ history: s.history.map((h) => (h.uri === uri ? { ...h, position, duration } : h)) })),
      toggleFavorite: (item) => set((s) => ({ favorites: s.favorites.some((f) => f.uri === item.uri) ? s.favorites.filter((f) => f.uri !== item.uri) : [item, ...s.favorites] })),
      forget: (uri) => set((s) => ({ history: s.history.filter((h) => h.uri !== uri) })),
      clearHistory: () => set({ history: [] }),
    }),
    { name: 'pyrohorns-transmitir', storage: persistStorage, version: 1 },
  ),
);
