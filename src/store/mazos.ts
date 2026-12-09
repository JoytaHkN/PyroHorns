/** Mazos de tarjetas de estudio (de Estudio y de Ciberseguridad). El progreso de cada tarjeta vive en el repaso espaciado de Idiomas. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Card } from '@/lib/estudio';
import { persistStorage } from './storage';

export interface Deck {
  id: string;
  name: string;
  cards: (Card & { id: string })[];
}

interface State {
  decks: Record<string, Deck>;
  /** Añade tarjetas a un mazo (lo crea si no existe) sin repetir preguntas. Devuelve cuántas entraron. */
  add: (id: string, name: string, cards: Card[]) => number;
  remove: (id: string) => void;
}

export const useMazos = create<State>()(
  persist(
    (set, get) => ({
      decks: {},
      add: (id, name, cards) => {
        const deck = get().decks[id] ?? { id, name, cards: [] };
        const known = new Set(deck.cards.map((c) => c.q.toLowerCase()));
        const fresh = cards.filter((c) => !known.has(c.q.toLowerCase()));
        const base = deck.cards.length;
        set((s) => ({ decks: { ...s.decks, [id]: { ...deck, name, cards: [...deck.cards, ...fresh.map((c, i) => ({ ...c, id: `${id}:${base + i}` }))] } } }));
        return fresh.length;
      },
      remove: (id) =>
        set((s) => {
          const decks = { ...s.decks };
          delete decks[id];
          return { decks };
        }),
    }),
    { name: 'pyrohorns-mazos', storage: persistStorage, version: 1 },
  ),
);
