/** Lista de espera de instrucciones de cada chat: se escriben mientras el agente trabaja y salen solas, en orden. Solo en memoria. */
import { create } from 'zustand';

export interface Queued {
  id: string;
  text: string;
  web?: boolean;
  cloud?: boolean;
}

interface State {
  items: Record<string, Queued[]>;
  /** Tras «Detener» la lista espera a que el usuario la reanude. */
  paused: Record<string, boolean>;
  add: (key: string, item: Omit<Queued, 'id'>) => string;
  update: (key: string, id: string, text: string) => boolean;
  remove: (key: string, id: string) => void;
  /** Saca la primera. */
  next: (key: string) => Queued | undefined;
  pause: (key: string, paused: boolean) => void;
}

let counter = 0;

export const useQueue = create<State>()((set, get) => ({
  items: {},
  paused: {},
  add: (key, item) => {
    const id = `q${Date.now()}-${counter++}`;
    set((s) => ({ items: { ...s.items, [key]: [...(s.items[key] ?? []), { ...item, id }] } }));
    return id;
  },
  update: (key, id, text) => {
    if (!(get().items[key] ?? []).some((q) => q.id === id)) return false;
    set((s) => ({ items: { ...s.items, [key]: s.items[key]!.map((q) => (q.id === id ? { ...q, text } : q)) } }));
    return true;
  },
  remove: (key, id) => set((s) => ({ items: { ...s.items, [key]: (s.items[key] ?? []).filter((q) => q.id !== id) } })),
  next: (key) => {
    const first = (get().items[key] ?? [])[0];
    if (first) get().remove(key, first.id);
    return first;
  },
  pause: (key, paused) => set((s) => ({ paused: { ...s.paused, [key]: paused } })),
}));

/**
 * Manda la siguiente de la lista cuando el chat quedó libre. `armed` evita mandar dos seguidas antes de que el chat se ponga a
 * trabajar con la primera. Devuelve lo que hay que enviar, o null.
 */
export function dueNext(key: string, busy: boolean, armed: { current: boolean }): Queued | null {
  if (busy) {
    armed.current = false;
    return null;
  }
  const { items, paused } = useQueue.getState();
  if (armed.current || paused[key] || !(items[key] ?? []).length) return null;
  armed.current = true;
  return useQueue.getState().next(key) ?? null;
}
