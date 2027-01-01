/** P065: las pruebas lanzadas con «Probadores con IA», por proyecto, y lo elegido la última vez (teléfonos y modelo). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { MOTORES, PERSONAS_POR_DEFECTO, type Motor, type Recogida } from '@/lib/probadores';
import { persistStorage } from './storage';

export interface PruebaGuardada {
  id: number;
  /** Ruta del proyecto del Taller. */
  proyecto: string;
  appRepo: string;
  motor: Motor;
  modelo: string;
  personas: string[];
  fecha: number;
  /** Ya terminado en GitHub (`correcto` si todos acabaron bien). */
  terminado?: boolean;
  correcto?: boolean;
  /** Los informes descifrados. */
  recogida?: Recogida;
  /** Hallazgos que el usuario descartó (del emulador, ya sabidos…): `claveHallazgo`. No se mandan al Taller en bloque. */
  descartados?: string[];
}

interface Probadores {
  pruebas: PruebaGuardada[];
  personas: string[];
  motor: Motor;
  modelo: Record<Motor, string>;
  /** Id de Android escrito a mano por proyecto, si no se detecta. */
  appIds: Record<string, string>;
  agregar: (p: PruebaGuardada) => void;
  actualizar: (id: number, cambios: Partial<PruebaGuardada>) => void;
  quitar: (id: number) => void;
  alternarDescartado: (id: number, clave: string) => void;
  setPersonas: (ids: string[]) => void;
  setMotor: (m: Motor) => void;
  setModelo: (m: Motor, id: string) => void;
  setAppId: (proyecto: string, id: string) => void;
}

const MAX = 30;

export const useProbadores = create<Probadores>()(
  persist(
    (set) => ({
      pruebas: [],
      personas: PERSONAS_POR_DEFECTO,
      motor: 'claude',
      modelo: Object.fromEntries(MOTORES.map((m) => [m.id, m.modelos[0]!.id])) as Record<Motor, string>,
      appIds: {},
      agregar: (p) => set((s) => ({ pruebas: [p, ...s.pruebas.filter((x) => x.id !== p.id)].slice(0, MAX) })),
      actualizar: (id, cambios) => set((s) => ({ pruebas: s.pruebas.map((x) => (x.id === id ? { ...x, ...cambios } : x)) })),
      quitar: (id) => set((s) => ({ pruebas: s.pruebas.filter((x) => x.id !== id) })),
      alternarDescartado: (id, clave) =>
        set((s) => ({
          pruebas: s.pruebas.map((x) => {
            if (x.id !== id) return x;
            const ya = x.descartados ?? [];
            return { ...x, descartados: ya.includes(clave) ? ya.filter((c) => c !== clave) : [...ya, clave] };
          }),
        })),
      setPersonas: (personas) => set({ personas }),
      setMotor: (motor) => set({ motor }),
      setModelo: (m, id) => set((s) => ({ modelo: { ...s.modelo, [m]: id } })),
      setAppId: (proyecto, id) => set((s) => ({ appIds: { ...s.appIds, [proyecto]: id } })),
    }),
    { name: 'pyrohorns-probadores', storage: persistStorage, version: 1 },
  ),
);
