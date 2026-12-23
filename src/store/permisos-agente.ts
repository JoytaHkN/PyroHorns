/** Permisos individuales por agente del Taller. Persistente. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';
import type { WorkshopAgent } from './agent';
import { PERMISOS_DEFAULT, type PermisosAgente } from '@/lib/permisos-agente';

interface PermisosAgenteStore {
  agentes: Partial<Record<WorkshopAgent, PermisosAgente>>;
  permisosDe: (agente: WorkshopAgent) => PermisosAgente;
  setPermisos: (agente: WorkshopAgent, p: Partial<PermisosAgente>) => void;
  resetPermisos: (agente: WorkshopAgent) => void;
  resetTodos: () => void;
  /** Registro de autorizaciones y denegaciones recientes. */
  registro: RegistroPermiso[];
  registrar: (entrada: Omit<RegistroPermiso, 'id' | 'fecha'>) => void;
}

export interface RegistroPermiso {
  id: string;
  fecha: number;
  agente: WorkshopAgent;
  herramienta: string;
  resultado: 'permitido' | 'denegado' | 'autorizado' | 'rechazado';
  motivo: string;
}

const MAX_REGISTRO = 100;
let seq = 0;

export const usePermisosAgente = create<PermisosAgenteStore>()(
  persist(
    (set, get) => ({
      agentes: {},
      permisosDe: (agente) => get().agentes[agente] ?? PERMISOS_DEFAULT,
      setPermisos: (agente, p) =>
        set((s) => ({
          agentes: { ...s.agentes, [agente]: { ...(s.agentes[agente] ?? PERMISOS_DEFAULT), ...p } },
        })),
      resetPermisos: (agente) =>
        set((s) => {
          const { [agente]: _, ...rest } = s.agentes;
          return { agentes: rest };
        }),
      resetTodos: () => set({ agentes: {} }),
      registro: [],
      registrar: (entrada) => {
        const id = `perm_${Date.now()}_${++seq}`;
        set((s) => ({
          registro: [{ ...entrada, id, fecha: Date.now() }, ...s.registro].slice(0, MAX_REGISTRO),
        }));
      },
    }),
    { name: 'pyrohorns-permisos-agente', storage: persistStorage },
  ),
);
