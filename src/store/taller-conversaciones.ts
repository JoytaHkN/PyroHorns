/**
 * Conversaciones del Taller guardadas (bloque C del plan unificado). Persistente; la lógica vive en
 * `lib/taller-conversaciones.ts`. Nada se borra salvo `remove`, que solo la pantalla de conversaciones llama tras confirmar.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AgentItem } from '@/lib/agent-chat';
import { migrateConvs } from '@/lib/respuestas-duplicadas';
import { detach, removeConv, saveInto, type ConvAgent, type SessionIds, type TallerConv } from '@/lib/taller-conversaciones';
import { persistStorage } from './storage';

interface State {
  list: TallerConv[];
  /** Clave del chat en vivo (el proyecto, o proyecto + conversación 2/3) → conversación que se está escribiendo ahora. */
  active: Record<string, string>;
  /** Guarda el estado vivo. Devuelve false si no pudo (entonces quien llama no debe borrar nada). */
  save: (path: string, agent: ConvAgent, items: AgentItem[], ids: SessionIds) => boolean;
  /** «Nueva conversación»: la actual queda en la lista y el proyecto queda sin activa. */
  detach: (path: string) => void;
  setActive: (path: string, id: string) => void;
  rename: (id: string, title: string) => void;
  archive: (id: string, archived: boolean) => void;
  remove: (id: string) => void;
}

export const useConvs = create<State>()(
  persist(
    (set, get) => ({
      list: [],
      active: {},
      save: (path, agent, items, ids) => {
        try {
          const next = saveInto(get().list, get().active, path, agent, items, ids, Date.now());
          if (next.list !== get().list || next.active !== get().active) set({ list: next.list, active: next.active });
          // Sin mensajes no hay nada que guardar y eso no es un fallo.
          if (!items.some((x) => x.kind === 'user')) return true;
          const id = get().active[path];
          return Boolean(id && get().list.some((c) => c.id === id));
        } catch {
          return false;
        }
      },
      detach: (path) => set((s) => ({ active: detach(s.active, path) })),
      setActive: (path, id) => set((s) => ({ active: { ...s.active, [path]: id } })),
      rename: (id, title) => {
        const t = title.replace(/\s+/g, ' ').trim();
        if (t) set((s) => ({ list: s.list.map((c) => (c.id === id ? { ...c, title: t } : c)) }));
      },
      archive: (id, archived) => set((s) => ({ list: s.list.map((c) => (c.id === id ? { ...c, archived } : c)) })),
      remove: (id) =>
        set((s) => ({
          list: removeConv(s.list, id),
          active: Object.fromEntries(Object.entries(s.active).filter(([, v]) => v !== id)),
        })),
    }),
    {
      name: 'pyrohorns-taller-conversaciones',
      storage: persistStorage,
      // 2: se quitan las burbujas repetidas que dejó el fallo de OpenCode (`lib/respuestas-duplicadas.ts`).
      version: 2,
      migrate: (persisted, version) => migrateConvs(persisted, version) as State,
    },
  ),
);
