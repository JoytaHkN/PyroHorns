/** El «Apunte maestro» de cada asignatura (versiones, avisos y complemento de internet). Se guarda en el teléfono. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MasterState } from '@/lib/apunte-maestro';
import { persistStorage } from './storage';

interface State {
  bySubject: Record<string, MasterState>;
  set: (subject: string, state: MasterState) => void;
  clear: (subject: string) => void;
}

export const useApuntes = create<State>()(
  persist(
    (set) => ({
      bySubject: {},
      set: (subject, state) => set((s) => ({ bySubject: { ...s.bySubject, [subject]: state } })),
      clear: (subject) =>
        set((s) => {
          const { [subject]: _gone, ...rest } = s.bySubject;
          return { bySubject: rest };
        }),
    }),
    { name: 'pyrohorns-apuntes', storage: persistStorage, version: 1 },
  ),
);
