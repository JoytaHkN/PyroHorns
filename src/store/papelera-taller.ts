/**
 * P057: la papelera del Taller. Un proyecto aquí queda oculto (con sus conversaciones) y se recupera al instante; a los 7 días la
 * pantalla del Taller lo borra de verdad. El consumo registrado del proyecto no se toca (sigue sumando en «Uso»).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { eliminable, type EnPapelera } from '@/lib/papelera-taller';
import { persistStorage } from './storage';

interface Papelera {
  lista: EnPapelera[];
  enviar: (path: string, name: string, at?: number) => void;
  recuperar: (path: string) => void;
  /** Ya se borró de verdad: sale de la lista. */
  olvidar: (path: string) => void;
}

export const usePapeleraTaller = create<Papelera>()(
  persist(
    (set) => ({
      lista: [],
      enviar: (path, name, at = Date.now()) => {
        if (!eliminable(path)) return;
        set((s) => ({ lista: [...s.lista.filter((e) => e.path !== path), { path, name, at }] }));
      },
      recuperar: (path) => set((s) => ({ lista: s.lista.filter((e) => e.path !== path) })),
      olvidar: (path) => set((s) => ({ lista: s.lista.filter((e) => e.path !== path) })),
    }),
    { name: 'pyrohorns-papelera-taller', storage: persistStorage, version: 1 },
  ),
);

/** ¿Este proyecto está en la papelera? */
export const enPapelera = (path: string): boolean => usePapeleraTaller.getState().lista.some((e) => e.path === path);
