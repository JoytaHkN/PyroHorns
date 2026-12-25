/** El pase de la app: la huella (o la clave del teléfono) nada más abrirla; la intro corre tapada por detrás. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface State {
  /** Pedir la huella al abrir la app. Activado por defecto; si el teléfono no tiene bloqueo de pantalla, no se pide. */
  enabled: boolean;
  /** Cuánto se puede estar fuera sin que vuelva a pedirla. */
  after: LockAfter;
  set: (patch: { enabled?: boolean; after?: LockAfter }) => void;
}

/** `inicio`: solo al abrir la app desde cero; un número, además tras esos minutos fuera. */
export type LockAfter = 'inicio' | 15 | 5 | 1;

/** ¿Hay que volver a pedir la huella al regresar? El selector de archivos y los permisos cuentan como salir. */
export const relocks = (after: LockAfter, leftAt: number, now: number): boolean => after !== 'inicio' && leftAt > 0 && now - leftAt > after * 60_000;

export const useAppLock = create<State>()(
  persist(
    (set) => ({
      enabled: true,
      after: 'inicio',
      set: (patch) => set(patch),
    }),
    { name: 'pyrohorns-app-lock', storage: persistStorage, version: 1 },
  ),
);

/** Solo en memoria: cada vez que se abre la app hay que pasar de nuevo. */
interface Gate {
  unlocked: boolean;
  /** El pase ya se resolvió una vez en esta apertura: se desbloqueó, está desactivado o el teléfono no tiene bloqueo. No vuelve a `false`
   *  (a diferencia de `unlocked`, que se pierde al volver tras un rato fuera): sirve para lo que debe esperar solo a la primera entrada. */
  passed: boolean;
  leftAt: number;
  set: (patch: Partial<Omit<Gate, 'set'>>) => void;
}
export const useAppGate = create<Gate>((set) => ({ unlocked: false, passed: false, leftAt: 0, set: (patch) => set(patch) }));
