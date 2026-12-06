/** P99: estado de la guía de dónde tocar (no se guarda). */
import { create } from 'zustand';

interface GuideState {
  /** Casilla que se está probando con la guía; null si no hay. */
  itemId: number | null;
  steps: string[];
  index: number;
  /** Frase que hay que decir (casillas de voz). */
  say: string | null;
  /** Toque de la Autoprueba que se enseña un momento. */
  flash: string | null;
  start: (itemId: number, steps: string[], say: string | null) => void;
  next: () => void;
  stop: () => void;
  showTap: (label: string) => void;
}

export const useGuide = create<GuideState>()((set, get) => ({
  itemId: null,
  steps: [],
  index: 0,
  say: null,
  flash: null,
  start: (itemId, steps, say) => set({ itemId, steps, index: 0, say }),
  next: () => {
    const { index, steps } = get();
    if (index + 1 < steps.length) set({ index: index + 1 });
    else set({ itemId: null, steps: [], index: 0, say: null });
  },
  stop: () => set({ itemId: null, steps: [], index: 0, say: null }),
  showTap: (label) => {
    set({ flash: label });
    setTimeout(() => get().flash === label && set({ flash: null }), 1200);
  },
}));
