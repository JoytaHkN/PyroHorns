/** Rutinas propias (ver `lib/rutinas-propias.ts`). Se guardan en el teléfono. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Routine } from '@/lib/rutinas-propias';
import { persistStorage } from './storage';

interface RoutinesState {
  routines: Routine[];
  save: (r: Routine) => void;
  remove: (id: string) => void;
}

export const useRoutines = create<RoutinesState>()(
  persist(
    (set) => ({
      routines: [],
      save: (r) => set((s) => ({ routines: s.routines.some((x) => x.id === r.id) ? s.routines.map((x) => (x.id === r.id ? r : x)) : [...s.routines, r] })),
      remove: (id) => set((s) => ({ routines: s.routines.filter((x) => x.id !== id) })),
    }),
    { name: 'pyrohorns-rutinas', storage: persistStorage, version: 1 },
  ),
);
