/** Progreso de «Idiomas»: el estado de repaso de cada tarjeta y el idioma elegido. Se guarda sin cifrar (no hay datos personales). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { review, type CardState, type Grade } from '@/lib/srs';
import { persistStorage } from './storage';

interface State {
  cards: Record<string, CardState>;
  /** Cuántas tarjetas se repasaron cada día (clave AAAA-MM-DD), para ver la constancia. */
  days: Record<string, number>;
  grade: (id: string, grade: Grade) => void;
}

const dayKey = (now: number) => new Date(now).toISOString().slice(0, 10);

export const useIdiomas = create<State>()(
  persist(
    (set) => ({
      cards: {},
      days: {},
      grade: (id, grade) =>
        set((s) => {
          const now = Date.now();
          const key = dayKey(now);
          return { cards: { ...s.cards, [id]: review(s.cards[id], grade, now) }, days: { ...s.days, [key]: (s.days[key] ?? 0) + 1 } };
        }),
    }),
    { name: 'pyrohorns-idiomas', storage: persistStorage, version: 1 },
  ),
);
