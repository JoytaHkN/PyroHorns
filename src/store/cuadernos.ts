/** Lo que cada cuaderno recuerda: su resumen, la guía de cada fuente, la conversación y cómo quiere las respuestas. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Length, Overview, Passage, Style } from '@/lib/cuaderno';
import { persistStorage } from './storage';

export interface Msg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Los fragmentos que se le dieron al modelo: [1], [2]… de la respuesta apuntan a ellos. */
  passages?: Passage[];
  at: number;
}

export interface Book {
  overview?: Overview & { at: number; key: string };
  guides: Record<string, Overview & { at: number }>;
  chat: Msg[];
  style: Style;
  length: Length;
}

const fresh = (): Book => ({ guides: {}, chat: [], style: 'normal', length: 'normal' });
/** Tope de mensajes guardados por cuaderno. */
export const MAX_CHAT = 60;

interface State {
  books: Record<string, Book>;
  patch: (library: string, change: (b: Book) => Partial<Book>) => void;
  clearChat: (library: string) => void;
}

export const useCuadernos = create<State>()(
  persist(
    (set) => ({
      books: {},
      patch: (library, change) =>
        set((s) => {
          const book = s.books[library] ?? fresh();
          const next = { ...book, ...change(book) };
          if (next.chat.length > MAX_CHAT) next.chat = next.chat.slice(-MAX_CHAT);
          return { books: { ...s.books, [library]: next } };
        }),
      clearChat: (library) => set((s) => ({ books: { ...s.books, [library]: { ...(s.books[library] ?? fresh()), chat: [] } } })),
    }),
    { name: 'pyrohorns-cuadernos', storage: persistStorage, version: 1 },
  ),
);

export const bookOf = (books: Record<string, Book>, library: string): Book => books[library] ?? fresh();
