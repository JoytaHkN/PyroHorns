/** Si las notas llevan bloqueo y cuántas veces falló el PIN (sin el PIN: ese vive cifrado en el almacén seguro). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface State {
  enabled: boolean;
  /** Se puede entrar con huella o rostro. */
  biometric: boolean;
  failures: number;
  lastFail: number;
  set: (patch: Partial<Omit<State, 'set'>>) => void;
}

export const useNotesLock = create<State>()(
  persist(
    (set) => ({
      enabled: false,
      biometric: false,
      failures: 0,
      lastFail: 0,
      set: (patch) => set(patch),
    }),
    { name: 'pyrohorns-notas-bloqueo', storage: persistStorage, version: 1 },
  ),
);

/** Solo en memoria: al cerrar la app vuelve a quedar bloqueado. */
interface Gate {
  unlocked: boolean;
  leftAt: number;
  set: (patch: Partial<Omit<Gate, 'set'>>) => void;
}
export const useNotesGate = create<Gate>((set) => ({ unlocked: false, leftAt: 0, set: (patch) => set(patch) }));
