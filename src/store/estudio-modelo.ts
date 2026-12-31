/** P061 (D): el modelo para estudiar de cada cuaderno o asignatura (por su nombre). Sin elegir, «Automático». */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ESTUDIO_AUTO } from '@/lib/estudio-modelo';
import { persistStorage } from './storage';

interface EstudioModelo {
  por: Record<string, string>;
  elegir: (nombre: string, id: string) => void;
}

export const useEstudioModelo = create<EstudioModelo>()(
  persist(
    (set) => ({
      por: {},
      elegir: (nombre, id) =>
        set((s) => {
          const por = { ...s.por };
          if (id === ESTUDIO_AUTO) delete por[nombre];
          else por[nombre] = id;
          return { por };
        }),
    }),
    { name: 'pyrohorns-estudio-modelo', storage: persistStorage, version: 1 },
  ),
);

export const modeloDe = (nombre: string): string => useEstudioModelo.getState().por[nombre] ?? ESTUDIO_AUTO;
