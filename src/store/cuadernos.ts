/** Lo que cada cuaderno recuerda: su resumen, la guía de cada fuente, la conversación y cómo quiere las respuestas. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Length, Level, Overview, Passage, Style } from '@/lib/cuaderno';
import { persistStorage } from './storage';

export interface Msg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Los fragmentos que se le dieron al modelo: [1], [2]… de la respuesta apuntan a ellos. */
  passages?: Passage[];
  at: number;
  /** P061: nada de las fuentes se parecía; guarda la pregunta para ofrecer responderla con conocimiento general. */
  sinFuentes?: string;
  /** P061: qué modelo respondió (OpenCode, Claude Code, el del teléfono…). */
  modelo?: string;
}

/** Algo que creó el Estudio y se queda guardado (como la lista de resultados de NotebookLM y better-vault). */
export interface StudioItem {
  id: string;
  /** El tipo del `ARTIFACTS` (resumen, cuestionario, tabla…). */
  kind: string;
  title: string;
  text: string;
  /** Las fuentes que se leyeron para crearlo. */
  sources: string[];
  at: number;
  /** Lo creó solo la app al llegar material nuevo desde Drive (no lo pediste tú). */
  auto?: boolean;
  /** P061: qué modelo lo escribió. */
  modelo?: string;
  /** P061 (B y C): el podcast y el video guardados (su content:// en la galería) y la ilustración de un diagrama (file://). */
  audio?: string;
  video?: string;
  imagen?: string;
  /** P068: la «Explicación animada» (ruta en Debian de su página .html, hecha por OpenCode o Claude Code con una habilidad). */
  pagina?: string;
}

/** Lo que una transformación sacó de una fuente (una «idea» en open-notebook). */
export interface Insight {
  id: string;
  label: string;
  text: string;
  at: number;
}

export interface Book {
  studio: StudioItem[];
  insights: Record<string, Insight[]>;
  /** Cuánto de cada fuente usa el chat; sin valor, completa (si está encendida). */
  levels: Record<string, Level>;
  /** El chat también busca en internet y cita las páginas. */
  web: boolean;
  overview?: Overview & { at: number; key: string };
  guides: Record<string, Overview & { at: number }>;
  chat: Msg[];
  style: Style;
  length: Length;
}

const fresh = (): Book => ({ studio: [], insights: {}, levels: {}, web: false, guides: {}, chat: [], style: 'normal', length: 'normal' });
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
          const book = { ...fresh(), ...(s.books[library] ?? {}) };
          const next = { ...book, ...change(book) };
          if (next.chat.length > MAX_CHAT) next.chat = next.chat.slice(-MAX_CHAT);
          return { books: { ...s.books, [library]: next } };
        }),
      clearChat: (library) => set((s) => ({ books: { ...s.books, [library]: { ...fresh(), ...(s.books[library] ?? {}), chat: [] } } })),
    }),
    { name: 'pyrohorns-cuadernos', storage: persistStorage, version: 1 },
  ),
);

/** Un cuaderno con todo lo que debe tener, aunque lo guardado sea de una versión anterior. */
export const bookOf = (books: Record<string, Book>, library: string): Book => ({ ...fresh(), ...(books[library] ?? {}) });
