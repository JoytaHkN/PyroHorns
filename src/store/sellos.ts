/**
 * Tus firmas y huellas ya limpias. Los PNG están en `files/sellos/`, que las reglas de copia (`plugins/with-backup-rules.js`) dejan fuera de las
 * copias de seguridad de Android; esta lista (nombres y rutas) sí viaja con ellas. Tras restaurar en otro teléfono puede haber firmas sin imagen:
 * la pantalla las marca como «imagen perdida» (`lostSeals`) y el Escáner no las ofrece.
 */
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
