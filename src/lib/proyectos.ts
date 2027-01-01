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
  /** P058 B: día de inicio (AAAA-MM-DD), para la línea de tiempo. */
  start?: string;
  /** P058 B: tarea, fallo o idea (como en Linear). Sin él, tarea. */
  tipo?: TipoTarjeta;
}

export type TipoTarjeta = 'tarea' | 'fallo' | 'idea';
export const TIPOS: { key: TipoTarjeta; label: string; icono: string }[] = [
  { key: 'tarea', label: 'Tarea', icono: '✅' },
  { key: 'fallo', label: 'Fallo', icono: '🐞' },
  { key: 'idea', label: 'Idea', icono: '💡' },
];
export const iconoTipo = (t?: TipoTarjeta) => TIPOS.find((x) => x.key === (t ?? 'tarea'))!.icono;

export interface Board {
  id: string;
  name: string;
  cards: Card[];
  /** P058 B: el proyecto del Taller al que va unido (su ruta en Debian), si lo está. */
  proyecto?: string;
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
  const num = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return `${num(n('pendiente'), 'pendiente', 'pendientes')} · ${n('haciendo')} en curso · ${num(n('hecho'), 'hecha', 'hechas')}${late ? ` · ${num(late, 'vencida', 'vencidas')}` : ''}`;
}

/** P058 B: cambia campos de una tarjeta (los `undefined` se quitan). */
export function updateCard(board: Board, id: string, patch: Partial<Omit<Card, 'id' | 'createdAt'>>): Board {
  return {
    ...board,
    cards: board.cards.map((c) => {
      if (c.id !== id) return c;
      const next: Record<string, unknown> = { ...c, ...patch };
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
      return next as unknown as Card;
    }),
  };
}

/** El tablero unido a un proyecto del Taller, si hay. */
export const tableroDeProyecto = (boards: readonly Board[], path: string): Board | undefined => boards.find((b) => b.proyecto === path);

const DIA_MS = 86_400_000;
const aMs = (dia: string) => Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));
const aDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const esDia = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(aMs(s));

/** Suma (o resta) días a un AAAA-MM-DD. */
export const sumarDias = (dia: string, n: number): string => aDia(aMs(dia) + n * DIA_MS);
const diasEntre = (a: string, b: string) => Math.round((aMs(b) - aMs(a)) / DIA_MS);

export interface FilaTiempo {
  id: string;
  title: string;
  column: Column;
  tipo: TipoTarjeta;
  /** Día de inicio y de fin (incluido), contados desde `desde`. */
  ini: number;
  fin: number;
  vencida: boolean;
}

export interface LineaTiempo {
  desde: string;
  hasta: string;
  /** Días que abarca (incluidos los dos extremos). */
  dias: number;
  /** Dónde cae hoy, contado desde `desde`. */
  hoy: number;
  filas: FilaTiempo[];
  /** Tarjetas sin inicio ni fin (no se pueden dibujar). */
  sinFechas: number;
}

/**
 * P058 B: la línea de tiempo (Gantt) de un tablero: una barra por tarjeta con fechas, de su inicio a su fin (si solo tiene una, un
 * día). Abarca de la primera a la última fecha, con hoy siempre dentro y al menos una semana; ordenadas por inicio.
 */
export function lineaTiempo(cards: readonly Card[], hoy: string): LineaTiempo {
  const con = cards
    .map((c) => {
      const a = esDia(c.start) ? c.start : esDia(c.due) ? c.due : null;
      const b = esDia(c.due) ? c.due : a;
      if (!a || !b) return null;
      return { c, a: a <= b ? a : b, b: a <= b ? b : a };
    })
    .filter((x): x is { c: Card; a: string; b: string } => x !== null);
  let desde = [hoy, ...con.map((x) => x.a)].sort()[0]!;
  let hasta = [hoy, ...con.map((x) => x.b)].sort().pop()!;
  desde = sumarDias(desde, -1);
  hasta = sumarDias(hasta, 1);
  if (diasEntre(desde, hasta) < 6) hasta = sumarDias(desde, 6);
  const filas = con
    .sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1))
    .map(({ c, a, b }) => ({
      id: c.id,
      title: c.title,
      column: c.column,
      tipo: c.tipo ?? 'tarea',
      ini: diasEntre(desde, a),
      fin: diasEntre(desde, b),
      vencida: c.column !== 'hecho' && b < hoy,
    }));
  return { desde, hasta, dias: diasEntre(desde, hasta) + 1, hoy: diasEntre(desde, hoy), filas, sinFechas: cards.length - con.length };
}

/** Las marcas del eje: hasta `max` fechas repartidas (siempre la primera y la última). */
export function marcasEje(l: LineaTiempo, max = 4): { dia: string; pos: number }[] {
  const n = Math.max(2, Math.min(max, l.dias));
  return Array.from({ length: n }, (_, i) => {
    const pos = Math.round((i * (l.dias - 1)) / (n - 1));
    return { dia: sumarDias(l.desde, pos), pos };
  });
}
