/** Resumen de gastos por día, semana, mes o año, con comparación con el período anterior (como el de Tally). Puro. */
import { loans, type Loan } from './cuentas';
import type { MoneyRecord } from './finanzas';

export type Period = 'dia' | 'semana' | 'mes' | 'anio';
export const PERIODS: { id: Period; label: string }[] = [
  { id: 'dia', label: 'Día' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
  { id: 'anio', label: 'Año' },
];

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export interface Range {
  from: number;
  /** Inclusivo. */
  to: number;
  label: string;
}

/** El día `day` de ese mes; si el mes no llega (30 o 31 en febrero), su último día. */
const clampDay = (year: number, month: number, day: number): Date => {
  const base = new Date(year, month, 1);
  return new Date(base.getFullYear(), base.getMonth(), Math.min(day, new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()));
};

const THREE = (m: number) => MONTHS[m]!.slice(0, 3);

/** Tu «mes»: empieza el día de pago (`start`) y llega hasta la víspera del siguiente. Con `start` 1 es el mes del calendario. */
export function payMonth(anchor: Date, start: number): Range {
  const d = startOfDay(anchor);
  let from = clampDay(d.getFullYear(), d.getMonth(), start);
  if (d < from) from = clampDay(d.getFullYear(), d.getMonth() - 1, start);
  const next = clampDay(from.getFullYear(), from.getMonth() + 1, start);
  const last = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1);
  const label = start <= 1 ? cap(`${MONTHS[from.getMonth()]} de ${from.getFullYear()}`) : `${from.getDate()} ${THREE(from.getMonth())} – ${last.getDate()} ${THREE(last.getMonth())} ${last.getFullYear()}`;
  return { from: from.getTime(), to: next.getTime() - 1, label };
}

/** El período que contiene `anchor`. Las semanas empiezan el lunes; el mes, el día de pago (`start`). */
export function rangeOf(period: Period, anchor: Date, start = 1): Range {
  const d = startOfDay(anchor);
  if (period === 'dia') {
    return { from: d.getTime(), to: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1, label: `${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}` };
  }
  if (period === 'semana') {
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { from: monday.getTime(), to: new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 1).getTime() - 1, label: `${monday.getDate()} ${MONTHS[monday.getMonth()]!.slice(0, 3)} – ${sunday.getDate()} ${MONTHS[sunday.getMonth()]!.slice(0, 3)}` };
  }
  if (period === 'mes') return payMonth(d, start);
  return { from: new Date(d.getFullYear(), 0, 1).getTime(), to: new Date(d.getFullYear() + 1, 0, 1).getTime() - 1, label: String(d.getFullYear()) };
}

/** Mueve `n` períodos hacia adelante (o atrás si es negativo). */
export function shift(period: Period, anchor: Date, n: number, start = 1): Date {
  const d = startOfDay(anchor);
  if (period === 'dia') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  if (period === 'semana') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n);
  if (period === 'mes') {
    const from = new Date(payMonth(d, start).from);
    return clampDay(from.getFullYear(), from.getMonth() + n, start);
  }
  return new Date(d.getFullYear() + n, 0, 1);
}

export interface Spending {
  spent: number;
  income: number;
  /** De mayor a menor. Los cargos de transferencias van juntos en «Cargos». */
  byCategory: [string, number][];
}

/** Gastos e ingresos de un rango: el cargo de un gasto cuenta en su categoría y el de una transferencia, en «Cargos». */
export function spendingIn(records: MoneyRecord[], from: number, to: number): Spending {
  const map = new Map<string, number>();
  let income = 0;
  const add = (c: string, n: number) => map.set(c, (map.get(c) ?? 0) + n);
  for (const r of records) {
    if (r.type === 'mov') {
      if (r.at < from || r.at > to) continue;
      if (r.kind === 'gasto') add(r.category, r.amount + (r.extra ?? 0));
      else income += r.amount;
    } else if (r.type === 'transfer' && r.charge && r.at >= from && r.at <= to) add('Cargos', r.charge);
  }
  const byCategory = [...map].sort((a, b) => b[1] - a[1]);
  return { spent: byCategory.reduce((n, [, v]) => n + v, 0), income, byCategory };
}

export interface Bar {
  label: string;
  value: number;
  /** Es el período que se está viendo. */
  current: boolean;
}

/** Las barras del resumen: la semana de lunes a domingo (para el día), las últimas 8 semanas (para el mes), 12 meses (para el año). */
export function bars(records: MoneyRecord[], period: Period, anchor: Date): Bar[] {
  const out: Bar[] = [];
  const total = (r: Range) => spendingIn(records, r.from, r.to).spent;
  if (period === 'dia' || period === 'semana') {
    const week = rangeOf('semana', anchor);
    const days = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
    for (let i = 0; i < 7; i++) {
      const day = new Date(week.from);
      day.setDate(day.getDate() + i);
      out.push({ label: days[i]!, value: total(rangeOf('dia', day)), current: period === 'dia' ? startOfDay(day).getTime() === startOfDay(anchor).getTime() : false });
    }
    if (period === 'semana') out.forEach((b) => (b.current = true));
  } else if (period === 'mes') {
    for (let i = 7; i >= 0; i--) {
      const r = rangeOf('semana', shift('semana', anchor, -i));
      out.push({ label: `${new Date(r.from).getDate()}/${new Date(r.from).getMonth() + 1}`, value: total(r), current: i === 0 });
    }
  } else {
    const year = anchor.getFullYear();
    for (let m = 0; m < 12; m++) out.push({ label: MONTHS[m]!.slice(0, 1).toUpperCase(), value: total(rangeOf('mes', new Date(year, m, 1))), current: m === anchor.getMonth() });
  }
  return out;
}

/** Cuánto cambió respecto del período anterior: porcentaje, o null si antes no había nada. */
export function change(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

/** Préstamos con algo por devolver, para el resumen y los recordatorios. */
export const openLoans = (records: MoneyRecord[]): Loan[] => loans(records).filter((l) => !l.closed);
