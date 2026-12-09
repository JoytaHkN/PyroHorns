/** Descargas en curso que no son modelos (voz, reconocimiento de texto, Linux…): el aviso global las muestra todas. */
import { create } from 'zustand';

export interface Transfer {
  id: string;
  label: string;
  done: number;
  /** 0 si no se sabe. */
  total: number;
}

interface State {
  items: Transfer[];
  start: (id: string, label: string, total: number) => void;
  progress: (id: string, done: number, total?: number) => void;
  end: (id: string) => void;
}

export const useTransfers = create<State>()((set) => ({
  items: [],
  start: (id, label, total) => set((s) => ({ items: [...s.items.filter((t) => t.id !== id), { id, label, done: 0, total }] })),
  progress: (id, done, total) => set((s) => ({ items: s.items.map((t) => (t.id === id ? { ...t, done, total: total || t.total } : t)) })),
  end: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));
