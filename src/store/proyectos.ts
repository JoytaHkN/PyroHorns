/** Tableros de «Proyectos». Se guardan en el teléfono. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addCard, moveCard, removeCard, updateCard, type Board, type Card } from '@/lib/proyectos';
import { persistStorage } from './storage';

interface State {
  boards: Board[];
  /** `proyecto`: la ruta del proyecto del Taller al que va unido (P058 B). */
  createBoard: (id: string, name: string, proyecto?: string) => void;
  removeBoard: (id: string) => void;
  add: (boardId: string, card: Omit<Card, 'column'>) => void;
  move: (boardId: string, cardId: string, step: 1 | -1) => void;
  remove: (boardId: string, cardId: string) => void;
  update: (boardId: string, cardId: string, patch: Partial<Omit<Card, 'id' | 'createdAt'>>) => void;
}

const on = (boards: Board[], id: string, f: (b: Board) => Board) => boards.map((b) => (b.id === id ? f(b) : b));

export const useProyectos = create<State>()(
  persist(
    (set) => ({
      boards: [],
      createBoard: (id, name, proyecto) => set((s) => ({ boards: [...s.boards, { id, name, cards: [], ...(proyecto ? { proyecto } : {}) }] })),
      removeBoard: (id) => set((s) => ({ boards: s.boards.filter((b) => b.id !== id) })),
      add: (boardId, card) => set((s) => ({ boards: on(s.boards, boardId, (b) => addCard(b, card)) })),
      move: (boardId, cardId, step) => set((s) => ({ boards: on(s.boards, boardId, (b) => moveCard(b, cardId, step)) })),
      remove: (boardId, cardId) => set((s) => ({ boards: on(s.boards, boardId, (b) => removeCard(b, cardId)) })),
      update: (boardId, cardId, patch) => set((s) => ({ boards: on(s.boards, boardId, (b) => updateCard(b, cardId, patch)) })),
    }),
    { name: 'pyrohorns-proyectos', storage: persistStorage, version: 1 },
  ),
);
