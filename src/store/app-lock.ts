/** El pase de la app: la huella (o la clave del teléfono) al abrirla, después de la pantalla de carga. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface State {
  /** Pedir la huella al abrir la app. Activado por defecto; si el teléfono no tiene bloqueo de pantalla, no se pide. */
  enabled: boolean;
  set: (enabled: boolean) => void;
}

export const useAppLock = create<State>()(
  persist(
    (set) => ({
      enabled: true,
      set: (enabled) => set({ enabled }),
    }),
    { name: 'pyrohorns-app-lock', storage: persistStorage, version: 1 },
  ),
);

/** Solo en memoria: cada vez que se abre la app hay que pasar de nuevo. */
interface Gate {
  unlocked: boolean;
  leftAt: number;
  set: (patch: Partial<Omit<Gate, 'set'>>) => void;
}
export const useAppGate = create<Gate>((set) => ({ unlocked: false, leftAt: 0, set: (patch) => set(patch) }));

/** Cuánto tiempo puedes salir de la app sin que vuelva a pedir la huella (el selector de archivos y los permisos cuentan como salir). */
export const APP_LOCK_GRACE_MS = 60_000;
