/** Cómo se ven las notas: cuadrícula o lista, y en qué orden (reciente o el que armaste tú). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Sort } from '@/lib/keep';
import { persistStorage } from './storage';

interface State {
  layout: 'cuadricula' | 'lista';
  sort: Sort;
  set: (patch: Partial<Omit<State, 'set'>>) => void;
}

export const useKeepUi = create<State>()(
  persist(
    (set) => ({
      layout: 'cuadricula',
      sort: 'recientes',
      set: (patch) => set(patch),
    }),
    { name: 'pyrohorns-notas-ui', storage: persistStorage, version: 1 },
  ),
);
