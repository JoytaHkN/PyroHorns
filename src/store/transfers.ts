/** Descargas en curso que no son modelos (voz, reconocimiento de texto, Linux…): el aviso global las muestra todas. */
import { create } from 'zustand';

export interface Transfer {
  id: string;
  label: string;
  done: number;
  /** 0 si no se sabe. */
  total: number;
  /** Los trabajos de Git informan porcentaje, no bytes. */
  mode?: 'bytes' | 'percent';
  /** Última fase conocida cuando la fuente no da un porcentaje útil. */
  detail?: string;
}

interface State {
  items: Transfer[];
  start: (id: string, label: string, total: number, mode?: Transfer['mode']) => void;
  progress: (id: string, done: number, total?: number, detail?: string) => void;
  end: (id: string) => void;
}

export const useTransfers = create<State>()((set) => ({
  items: [],
  start: (id, label, total, mode = 'bytes') => set((s) => ({ items: [...s.items.filter((t) => t.id !== id), { id, label, done: 0, total, mode }] })),
  progress: (id, done, total, detail) => set((s) => ({ items: s.items.map((t) => (t.id === id ? { ...t, done, total: total || t.total, ...(detail ? { detail } : {}) } : t)) })),
  end: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));
