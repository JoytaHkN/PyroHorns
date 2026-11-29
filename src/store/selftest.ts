/** Última Autoprueba y las marcas a mano (P39): se guardan para poder salir a probar y volver. Sin nombres (S9). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Manual, SelfTestRun } from '@/lib/selftest/report';
import { persistStorage } from './storage';

interface SelfTestState {
  run: SelfTestRun | null;
  /** Archivo del informe en APK IA/diagnosticos. */
  path: string | null;
  /** Qué se está probando ahora; null si no corre. No se guarda. */
  current: string | null;
  setCurrent: (current: string | null) => void;
  start: (run: SelfTestRun, path: string | null) => void;
  update: (run: SelfTestRun) => void;
  /** Tocar otra vez la misma marca la quita. */
  mark: (id: number, value: Manual) => void;
}

export const useSelfTest = create<SelfTestState>()(
  persist(
    (set) => ({
      run: null,
      path: null,
      current: null,
      setCurrent: (current) => set({ current }),
      start: (run, path) => set({ run, path }),
      // Las marcas puestas mientras corre no se pisan.
      update: (run) => set((s) => ({ run: { ...run, manual: s.run?.manual ?? run.manual } })),
      mark: (id, value) =>
        set((s) => {
          if (!s.run) return s;
          const { [id]: previous, ...manual } = s.run.manual;
          return { run: { ...s.run, manual: previous === value ? manual : { ...manual, [id]: value } } };
        }),
    }),
    { name: 'pyrohorns-selftest', storage: persistStorage, version: 1, partialize: ({ run, path }) => ({ run, path }) },
  ),
);
