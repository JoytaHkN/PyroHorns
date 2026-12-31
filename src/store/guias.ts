/** P056: los pasos marcados como hechos en cada guía (Mi PC…), para seguir donde se quedó. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { alternarPaso } from '@/lib/guias';
import { persistStorage } from './storage';

interface Guias {
  hechos: Record<string, number[]>;
  alternar: (guia: string, n: number, total: number) => void;
  reiniciar: (guia: string) => void;
}

export const useGuias = create<Guias>()(
  persist(
    (set) => ({
      hechos: {},
      alternar: (guia, n, total) => set((s) => ({ hechos: { ...s.hechos, [guia]: alternarPaso(s.hechos[guia] ?? [], n, total) } })),
      reiniciar: (guia) =>
        set((s) => {
          const { [guia]: _, ...resto } = s.hechos;
          return { hechos: resto };
        }),
    }),
    { name: 'pyrohorns-guias', storage: persistStorage, version: 1 },
  ),
);
