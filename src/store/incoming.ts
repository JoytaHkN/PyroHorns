/** Lo que llegó de otra app (P28-F5), a la espera de que el editor de notas lo recoja. Nunca se guarda solo (S11). */
import { create } from 'zustand';

interface IncomingState {
  text: string | null;
  set: (text: string) => void;
  /** Lo devuelve una sola vez. */
  take: () => string | null;
}

export const useIncoming = create<IncomingState>((set, get) => ({
  text: null,
  set: (text) => set({ text }),
  take: () => {
    const text = get().text;
    set({ text: null });
    return text;
  },
}));
