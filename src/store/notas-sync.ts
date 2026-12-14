/** Con qué nube se sincronizan las notas y qué había la última vez (sin textos: solo ids y fechas). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Base } from '@/lib/notas-sync';
import type { CloudId } from '@/lib/nubes';
import { persistStorage } from './storage';

interface State {
  cloud: CloudId | null;
  /** Sincronizar sola al abrir las notas (a lo sumo cada 10 minutos). */
  auto: boolean;
  base: Base;
  last: number;
  report: string;
  set: (patch: Partial<Omit<State, 'set'>>) => void;
}

export const useNotasSync = create<State>()(
  persist(
    (set) => ({ cloud: null, auto: false, base: {}, last: 0, report: '', set: (patch) => set(patch) }),
    { name: 'pyrohorns-notas-sync', storage: persistStorage, version: 1 },
  ),
);
