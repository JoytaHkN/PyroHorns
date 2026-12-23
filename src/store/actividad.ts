/** Centro de actividad: registro persistente de operaciones de la app. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

export type ActividadEstado = 'pendiente' | 'ejecutando' | 'completada' | 'error' | 'cancelada';

export interface Actividad {
  id: string;
  titulo: string;
  descripcion?: string;
  origen: string;
  estado: ActividadEstado;
  inicio: number;
  fin?: number;
  progreso?: number;
  resultado?: string;
  error?: string;
  ruta?: string;
}

const MAX_HISTORIAL = 200;
const MAX_EDAD_MS = 7 * 24 * 60 * 60 * 1000;

interface ActividadStore {
  items: Actividad[];
  registrar: (a: Omit<Actividad, 'id' | 'inicio' | 'estado'> & { id?: string; estado?: ActividadEstado }) => string;
  actualizar: (id: string, cambios: Partial<Pick<Actividad, 'estado' | 'fin' | 'progreso' | 'resultado' | 'error'>>) => void;
  eliminar: (id: string) => void;
  limpiar: () => void;
  recuperar: () => void;
  depurar: () => void;
}

let seq = 0;
const uid = (): string => `act_${Date.now()}_${++seq}`;

export const useActividad = create<ActividadStore>()(
  persist(
    (set, get) => ({
      items: [],
      registrar: (a) => {
        const id = a.id ?? uid();
        const item: Actividad = { ...a, id, estado: a.estado ?? 'ejecutando', inicio: Date.now() };
        set((s) => ({ items: [item, ...s.items].slice(0, MAX_HISTORIAL) }));
        return id;
      },
      actualizar: (id, cambios) =>
        set((s) => ({
          items: s.items.map((x) => (x.id === id ? { ...x, ...cambios } : x)),
        })),
      eliminar: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
      limpiar: () => set({ items: [] }),
      recuperar: () =>
        set((s) => ({
          items: s.items.map((x) =>
            x.estado === 'ejecutando'
              ? { ...x, estado: 'cancelada' as const, fin: Date.now(), resultado: 'Interrumpida por cierre de la aplicación' }
              : x,
          ),
        })),
      depurar: () => {
        const corte = Date.now() - MAX_EDAD_MS;
        const items = get().items.filter((x) => x.estado === 'ejecutando' || x.inicio > corte);
        set({ items: items.slice(0, MAX_HISTORIAL) });
      },
    }),
    { name: 'pyrohorns-actividad', storage: persistStorage },
  ),
);
