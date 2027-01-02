/** P128: la ficha de estilo de los videos, guardada para que todos (lecciones, cuadernos, repasos) la usen sin repetirla. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ESTILO_INICIAL, estiloValido, type EstiloVideo } from '@/lib/video/estilo';
import { persistStorage } from './storage';

interface VideoEstiloState {
  estilo: EstiloVideo;
  cambiar: (parte: Partial<EstiloVideo>) => void;
  restablecer: () => void;
}

export const useVideoEstilo = create<VideoEstiloState>()(
  persist(
    (set) => ({
      estilo: ESTILO_INICIAL,
      cambiar: (parte) => set((s) => ({ estilo: estiloValido({ ...s.estilo, ...parte }) })),
      restablecer: () => set({ estilo: ESTILO_INICIAL }),
    }),
    {
      name: 'pyrohorns-video-estilo',
      storage: persistStorage,
      version: 1,
      merge: (saved, actual) => ({ ...actual, estilo: estiloValido((saved as Partial<VideoEstiloState> | undefined)?.estilo) }),
    },
  ),
);
