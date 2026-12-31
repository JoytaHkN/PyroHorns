/**
 * P071 (parte 2, decidido el 2026-12-31): el «catastro» de la modalidad. Registra, por función de la app y por modelo (OpenCode Go,
 * gratis o Claude), cuántas veces se usó, cuántas letras entraron y salieron, cuánto costó (cuando el motor lo informa) y los reintentos.
 * Se muestra dentro de «Uso». La lógica pura de qué modelo usa cada función está en `lib/smo/reparto.ts` y `lib/reparto-run.ts`.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Funcion } from '@/lib/smo/reparto';
import { persistStorage } from './storage';

/** De qué clase es el modelo que atendió la función (para el desglose por modelo). */
export type ClaseModelo = 'go' | 'gratis' | 'claude';

export interface UsoCatastro {
  usos: number;
  letrasIn: number;
  letrasOut: number;
  /** US$ acumulados cuando el motor los informa (OpenCode gratis = 0; Claude los informa; Go a veces no). */
  usd: number;
  reintentos: number;
}

/** La entrada de un registro concreto. */
export interface Apunte {
  funcion: Funcion;
  clase: ClaseModelo;
  /** Id del catálogo del modelo (para enseñar su nombre). */
  modelId: string;
  letrasIn?: number;
  letrasOut?: number;
  usd?: number;
  reintento?: boolean;
}

const vacio = (): UsoCatastro => ({ usos: 0, letrasIn: 0, letrasOut: 0, usd: 0, reintentos: 0 });

interface CatastroState {
  /** `funcion` → (`clase|modelId` → acumulado). */
  registro: Record<string, Record<string, UsoCatastro & { clase: ClaseModelo; modelId: string }>>;
  registrar: (a: Apunte) => void;
  limpiar: () => void;
}

export const useCatastro = create<CatastroState>()(
  persist(
    (set) => ({
      registro: {},
      registrar: (a) =>
        set((s) => {
          const clave = `${a.clase}|${a.modelId}`;
          const porFuncion = { ...(s.registro[a.funcion] ?? {}) };
          const prev = porFuncion[clave] ?? { ...vacio(), clase: a.clase, modelId: a.modelId };
          porFuncion[clave] = {
            clase: a.clase,
            modelId: a.modelId,
            usos: prev.usos + 1,
            letrasIn: prev.letrasIn + (a.letrasIn ?? 0),
            letrasOut: prev.letrasOut + (a.letrasOut ?? 0),
            usd: prev.usd + (a.usd ?? 0),
            reintentos: prev.reintentos + (a.reintento ? 1 : 0),
          };
          return { registro: { ...s.registro, [a.funcion]: porFuncion } };
        }),
      limpiar: () => set({ registro: {} }),
    }),
    { name: 'pyrohorns-catastro', storage: persistStorage, version: 1 },
  ),
);
