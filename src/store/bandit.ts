/** Lo que anota la persona jugando Bandit (P110): niveles superados, la clave hallada para cada nivel y sus notas. Solo en el teléfono. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { sanitizeLevels, withDone, withKey, withNotes, withoutKey, type Levels } from '@/lib/bandit';
import { persistStorage } from './storage';

interface State {
  levels: Levels;
  /** Anota la clave hallada en el nivel `from` (abre el siguiente) y da `from` por superado. */
  saveKey: (from: number, key: string) => void;
  /** Borra la clave guardada para entrar a un nivel. */
  clearKey: (level: number) => void;
  setNotes: (level: number, notes: string) => void;
  setDone: (level: number, done: boolean) => void;
  reset: () => void;
}

export const useBandit = create<State>()(
  persist(
    (set) => ({
      levels: {},
      saveKey: (from, key) => set((s) => ({ levels: withKey(s.levels, from, key) })),
      clearKey: (level) => set((s) => ({ levels: withoutKey(s.levels, level) })),
      setNotes: (level, notes) => set((s) => ({ levels: withNotes(s.levels, level, notes) })),
      setDone: (level, done) => set((s) => ({ levels: withDone(s.levels, level, done) })),
      reset: () => set({ levels: {} }),
    }),
    {
      name: 'pyrohorns-bandit',
      storage: persistStorage,
      version: 1,
      // Lo guardado puede estar dañado: se limpia al leerlo, no se confía en su forma.
      merge: (persisted, current) => ({ ...current, levels: sanitizeLevels((persisted as { levels?: unknown } | null | undefined)?.levels) }),
    },
  ),
);
