/** Lo que llegó de otra app (P28-F5), a la espera de que el editor de notas lo recoja. Nunca se guarda solo (S11). */
import { create } from 'zustand';
import type { PickedImage } from '@/lib/vision-pick';

interface IncomingState {
  text: string | null;
  /** Una imagen compartida (P77): el chat la recoge como adjunto y el usuario decide qué preguntar. */
  image: PickedImage | null;
  set: (text: string) => void;
  setImage: (image: PickedImage | null) => void;
  /** Lo devuelve una sola vez. */
  take: () => string | null;
}

export const useIncoming = create<IncomingState>((set, get) => ({
  text: null,
  image: null,
  set: (text) => set({ text }),
  setImage: (image) => set({ image }),
  take: () => {
    const text = get().text;
    set({ text: null });
    return text;
  },
}));
