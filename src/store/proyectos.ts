/** Tableros de «Proyectos». Se guardan en el teléfono. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addCard, moveCard, removeCard, type Board, type Card } from '@/lib/proyectos';
import { persistStorage } from './storage';

interface State {
  boards: Board[];
  createBoard: (id: string, name: string) => void;
  removeBoard: (id: string) => void;
  add: (boardId: string, card: Omit<Card, 'column'>) => void;
  move: (boardId: string, cardId: string, step: 1 | -1) => void;
  remove: (boardId: string, cardId: string) => void;
}

const on = (boards: Board[], id: string, f: (b: Board) => Board) => boards.map((b) => (b.id === id ? f(b) : b));

export const useProyectos = create<State>()(
  persist(
    (set) => ({
      boards: [],
      createBoard: (id, name) => set((s) => ({ boards: [...s.boards, { id, name, cards: [] }] })),
      removeBoard: (id) => set((s) => ({ boards: s.boards.filter((b) => b.id !== id) })),
      add: (boardId, card) => set((s) => ({ boards: on(s.boards, boardId, (b) => addCard(b, card)) })),
      move: (boardId, cardId, step) => set((s) => ({ boards: on(s.boards, boardId, (b) => moveCard(b, cardId, step)) })),
      remove: (boardId, cardId) => set((s) => ({ boards: on(s.boards, boardId, (b) => removeCard(b, cardId)) })),
    }),
    { name: 'pyrohorns-proyectos', storage: persistStorage, version: 1 },
  ),
);
