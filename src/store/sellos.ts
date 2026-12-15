/** Tus firmas y huellas ya limpias (los PNG están en la carpeta de documentos de la app, fuera de las copias de seguridad). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Seal } from '@/lib/sellos';
import { persistStorage } from './storage';

interface State {
  seals: Seal[];
  add: (seal: Seal) => void;
  remove: (id: string) => void;
  rename: (id: string, name: string) => void;
}

export const useSellos = create<State>()(
  persist(
    (set) => ({
      seals: [],
      add: (seal) => set((s) => ({ seals: [...s.seals, seal] })),
      remove: (id) => set((s) => ({ seals: s.seals.filter((x) => x.id !== id) })),
      rename: (id, name) => set((s) => ({ seals: s.seals.map((x) => (x.id === id ? { ...x, name } : x)) })),
    }),
    { name: 'pyrohorns-sellos', storage: persistStorage, version: 1 },
  ),
);
