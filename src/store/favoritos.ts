/**
 * Funciones favoritas de Explorar: solo los `id` del registro (`lib/herramientas.ts`), en el orden en que se eligieron.
 * La lógica de alternar y de resolver los `id` está en `lib/favoritos.ts`.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { alternarFavorito } from '@/lib/favoritos';
import { persistStorage } from './storage';

interface State {
  ids: string[];
  /** Agrega la función a los favoritos o, si ya estaba, la quita. */
  toggle: (id: string) => void;
}

export const useFavoritos = create<State>()(
  persist(
    (set) => ({
      ids: [],
      toggle: (id) => set((s) => ({ ids: alternarFavorito(s.ids, id) })),
    }),
    { name: 'pyrohorns-favoritos', storage: persistStorage, version: 1 },
  ),
);
