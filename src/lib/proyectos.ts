/** «Proyectos»: tableros de tareas locales (reemplazo propio de Plane/ClickUp: sin servidor ni cuenta, funciona sin conexión). Lógica pura. */
export type Column = 'pendiente' | 'haciendo' | 'hecho';
export const COLUMNS: { key: Column; label: string }[] = [
  { key: 'pendiente', label: 'Pendiente' },
  { key: 'haciendo', label: 'Haciendo' },
  { key: 'hecho', label: 'Hecho' },
];

export interface Card {
  id: string;
  title: string;
  note?: string;
  column: Column;
  createdAt: number;
  /** Día límite (AAAA-MM-DD), opcional. */
  due?: string;
}

export interface Board {
  id: string;
  name: string;
  cards: Card[];
}

const order = (c: Column): number => COLUMNS.findIndex((x) => x.key === c);

export const addCard = (board: Board, card: Omit<Card, 'column'> & { column?: Column }): Board => ({ ...board, cards: [...board.cards, { ...card, column: card.column ?? 'pendiente' }] });

/** Mueve una tarjeta una columna a la derecha (1) o a la izquierda (-1); en los extremos no hace nada. */
export function moveCard(board: Board, id: string, step: 1 | -1): Board {
  return {
    ...board,
    cards: board.cards.map((c) => {
      if (c.id !== id) return c;
      const next = COLUMNS[order(c.column) + step];
      return next ? { ...c, column: next.key } : c;
    }),
  };
}

export const removeCard = (board: Board, id: string): Board => ({ ...board, cards: board.cards.filter((c) => c.id !== id) });

export const cardsIn = (board: Board, column: Column): Card[] => board.cards.filter((c) => c.column === column);

/** Hechas / total, de 0 a 1 (tablero vacío = 0). */
export function progress(board: Board): number {
  return board.cards.length ? cardsIn(board, 'hecho').length / board.cards.length : 0;
}

/** Vencidas: con día límite anterior a `today` (AAAA-MM-DD) y sin terminar. */
export const overdue = (board: Board, today: string): Card[] => board.cards.filter((c) => c.column !== 'hecho' && c.due !== undefined && c.due < today);

export function summary(board: Board, today: string): string {
  const n = (c: Column) => cardsIn(board, c).length;
  const late = overdue(board, today).length;
  return `${n('pendiente')} pendientes · ${n('haciendo')} en curso · ${n('hecho')} hechas${late ? ` · ${late} vencidas` : ''}`;
}
