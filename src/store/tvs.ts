/** P127: las teles que el usuario agregó a «Control remoto de TV» y cuál está en uso. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { normalizarDireccion, type Tv } from '@/lib/control-tv';
import { persistStorage } from './storage';

interface TvsState {
  tvs: Tv[];
  activa: string;
  agregar: (nombre: string, direccion: string) => Tv | null;
  quitar: (id: string) => void;
  elegir: (id: string) => void;
}

/** Deja solo teles con dirección válida y sin repetir (lo guardado pudo editarse a mano). */
export function sanearTvs(x: unknown): Tv[] {
  if (!Array.isArray(x)) return [];
  const vistas = new Set<string>();
  const res: Tv[] = [];
  for (const t of x as Partial<Tv>[]) {
    const d = typeof t?.direccion === 'string' ? normalizarDireccion(t.direccion) : null;
    if (!d || vistas.has(d) || typeof t.id !== 'string') continue;
    vistas.add(d);
    res.push({ id: t.id, nombre: String(t.nombre ?? '').trim().slice(0, 40) || d, direccion: d });
  }
  return res.slice(0, 20);
}

export const useTvs = create<TvsState>()(
  persist(
    (set, get) => ({
      tvs: [],
      activa: '',
      agregar: (nombre, direccion) => {
        const d = normalizarDireccion(direccion);
        if (!d) return null;
        const ya = get().tvs.find((t) => t.direccion === d);
        if (ya) {
          set({ activa: ya.id });
          return ya;
        }
        const tv: Tv = { id: `tv-${Date.now().toString(36)}`, nombre: nombre.trim().slice(0, 40) || d, direccion: d };
        set((s) => ({ tvs: sanearTvs([...s.tvs, tv]), activa: tv.id }));
        return tv;
      },
      quitar: (id) => set((s) => ({ tvs: s.tvs.filter((t) => t.id !== id), activa: s.activa === id ? '' : s.activa })),
      elegir: (activa) => set({ activa }),
    }),
    {
      name: 'pyrohorns-tvs',
      storage: persistStorage,
      version: 1,
      merge: (saved, actual) => {
        const s = (saved ?? {}) as Partial<TvsState>;
        const tvs = sanearTvs(s.tvs);
        return { ...actual, tvs, activa: tvs.some((t) => t.id === s.activa) ? (s.activa as string) : '' };
      },
    },
  ),
);
