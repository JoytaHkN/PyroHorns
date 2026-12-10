/** Lo que llegó de otra app (P28-F5), a la espera de que el editor de notas lo recoja. Nunca se guarda solo (S11). */
import { create } from 'zustand';
import type { PickedImage } from '@/lib/vision-pick';

interface IncomingState {
  text: string | null;
  /** Una imagen compartida (P77): el chat la recoge como adjunto y el usuario decide qué preguntar. */
  image: PickedImage | null;
  set: (text: string) => void;
  /** S11: texto de un enlace `pyrohorns://`; entra en el cuadro del chat y no se envía solo. */
  draft: string | null;
  setDraft: (draft: string | null) => void;
  setImage: (image: PickedImage | null) => void;
  /** La intro ya pasó: se puede abrir una pantalla encima sin que el inicio la reemplace. */
  introDone: boolean;
  /** Pantalla pedida desde fuera mientras todavía se mostraba la intro. */
  landing: { pathname: string; params?: Record<string, string> } | null;
  /** Lo devuelve una sola vez. */
  take: () => string | null;
}

export const useIncoming = create<IncomingState>((set, get) => ({
  text: null,
  image: null,
  set: (text) => set({ text }),
  draft: null,
  introDone: false,
  landing: null,
  setDraft: (draft) => set({ draft }),
  setImage: (image) => set({ image }),
  take: () => {
    const text = get().text;
    set({ text: null });
    return text;
  },
}));
