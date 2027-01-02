/** P133: cómo se ve el vidrio y qué hay detrás (nivel, fondo y foto propia). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { esFondoApp, esNivelVidrio, type FondoApp, type NivelVidrio } from '@/lib/vidrio';
import { persistStorage } from './storage';

interface VidrioState {
  nivel: NivelVidrio;
  fondo: FondoApp;
  /** Ruta de la foto propia (copiada dentro de la app); sin ella, «Mi foto» usa la escena. */
  fotoUri: string | null;
  setNivel: (n: NivelVidrio) => void;
  setFondo: (f: FondoApp) => void;
  setFoto: (uri: string | null) => void;
}

export const useVidrio = create<VidrioState>()(
  persist(
    (set) => ({
      nivel: 'completo',
      fondo: 'escena',
      fotoUri: null,
      setNivel: (nivel) => set({ nivel }),
      setFondo: (fondo) => set({ fondo }),
      setFoto: (fotoUri) => set(fotoUri ? { fotoUri, fondo: 'foto' } : { fotoUri: null, fondo: 'escena' }),
    }),
    {
      name: 'pyrohorns-vidrio',
      storage: persistStorage,
      version: 1,
      // Lo guardado pudo editarse a mano: se descarta lo que no sea un valor conocido.
      merge: (guardado, actual) => {
        const g = (guardado ?? {}) as Partial<VidrioState>;
        return {
          ...actual,
          nivel: esNivelVidrio(g.nivel) ? g.nivel : actual.nivel,
          fondo: esFondoApp(g.fondo) ? g.fondo : actual.fondo,
          fotoUri: typeof g.fotoUri === 'string' ? g.fotoUri : null,
        };
      },
    },
  ),
);
