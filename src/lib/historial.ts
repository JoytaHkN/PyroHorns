/** Historial de Finanzas (como el de Tally): todo lo anotado en una lista, con filtros, búsqueda y agrupado por mes y día. Puro. */
import { loans, type Account } from './cuentas';
import { pesos, type MoneyRecord } from './finanzas';

export type EntryKind = 'gasto' | 'ingreso' | 'transfer' | 'ajuste' | 'prestamo' | 'pago';

export const KIND_LABEL: Record<EntryKind, string> = { gasto: 'Gasto', ingreso: 'Ingreso', transfer: 'Transferencia', ajuste: 'Ajuste de saldo', prestamo: 'Préstamo', pago: 'Pago de préstamo' };

export interface Entry {
  /** Id del registro del que viene (el de un préstamo es el del préstamo). */
  id: string;
  key: string;
  at: number;
  kind: EntryKind;
  /** Siempre positivo. */
  amount: number;
  /** Cargo que va dentro de la entrada (gasto con IVA, transferencia con comisión). */
  extra: number;
  title: string;
  category: string;
  /** Cuentas que toca (origen primero). */
  accountIds: string[];
  person: string;
  archived: boolean;
  /** Comuna y detalle de la compra, si se anotaron. */
  place: string;
  detail: string;
  /** Si suma (+), resta (−) o no mueve plata (0, una transferencia entre cuentas propias). */
  sign: 1 | -1 | 0;
}

/** Todo lo anotado, de lo más nuevo a lo más viejo. */
export function ledger(records: MoneyRecord[]): Entry[] {
  const out: Entry[] = [];
  for (const r of records) {
    if (r.type === 'mov') {
      out.push({ id: r.id, key: r.id, at: r.at, kind: r.kind, amount: r.amount, extra: r.extra ?? 0, title: r.who || r.category, category: r.category, accountIds: r.accountId ? [r.accountId] : [], person: r.who, archived: !!r.archived, place: r.place ?? '', detail: r.detail ?? '', sign: r.kind === 'ingreso' ? 1 : -1 });
    } else if (r.type === 'transfer') {
      out.push({ id: r.id, key: r.id, at: r.at, kind: 'transfer', amount: r.amount, extra: r.charge ?? 0, title: r.cardPayment ? 'Pago de tarjeta' : 'Transferencia', category: 'Transferencias', accountIds: [r.from, r.to].filter(Boolean), person: '', archived: !!r.archived, place: '', detail: '', sign: 0 });
    } else if (r.type === 'ajuste') {
      out.push({ id: r.id, key: r.id, at: r.at, kind: 'ajuste', amount: Math.abs(r.diff), extra: 0, title: 'Ajuste de saldo', category: 'Ajustes', accountIds: [r.account], person: '', archived: !!r.archived, place: '', detail: '', sign: r.diff >= 0 ? 1 : -1 });
    }
  }
  for (const l of loans(records)) {
    const borrowed = l.direction === 'debo';
    for (const d of l.draws) out.push({ id: l.id, key: `${l.id}:${d.id}`, at: d.at, kind: 'prestamo', amount: d.amount, extra: 0, title: `${borrowed ? 'Préstamo de' : 'Préstamo a'} ${l.person}`, category: 'Préstamos', accountIds: d.account ? [d.account] : [], person: l.person, archived: false, place: '', detail: '', sign: d.account ? (borrowed ? 1 : -1) : 0 });
    for (const p of l.payments) out.push({ id: l.id, key: `${l.id}:${p.id}`, at: p.at, kind: 'pago', amount: p.amount, extra: 0, title: `${borrowed ? 'Pago a' : 'Pago de'} ${l.person}`, category: 'Préstamos', accountIds: p.account ? [p.account] : [], person: l.person, archived: false, place: '', detail: '', sign: p.account ? (borrowed ? -1 : 1) : 0 });
  }
  return out.sort((a, b) => b.at - a.at);
}

export interface Filter {
  account?: string;
  kind?: EntryKind;
  category?: string;
  person?: string;
  from?: number;
  to?: number;
  query?: string;
  /** Ver solo los archivados. */
  archived?: boolean;
}

const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Texto donde busca la búsqueda: título, categoría, personas, cuentas, monto (con y sin puntos), tipo y mes. */
export function haystack(e: Entry, names: Map<string, string>): string {
  const d = new Date(e.at);
  return plain([e.title, e.category, e.person, e.place, e.detail, ...e.accountIds.map((id) => names.get(id) ?? ''), String(e.amount), pesos(e.amount), KIND_LABEL[e.kind], MONTHS[d.getMonth()]!, String(d.getFullYear())].join(' '));
}

export function filterEntries(list: Entry[], f: Filter, accountList: Account[]): Entry[] {
  const names = new Map(accountList.map((a) => [a.id, a.name]));
  const words = plain(f.query ?? '').split(/\s+/).filter(Boolean);
  return list.filter((e) => {
    if (!!f.archived !== e.archived) return false;
    if (f.account && !e.accountIds.includes(f.account)) return false;
    if (f.kind && e.kind !== f.kind) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.person && e.person !== f.person) return false;
    if (f.from !== undefined && e.at < f.from) return false;
    if (f.to !== undefined && e.at > f.to) return false;
    if (words.length) {
      const text = haystack(e, names);
      if (!words.every((w) => text.includes(w.replace(/\./g, '')) || text.includes(w))) return false;
    }
    return true;
  });
}

/** Cuántas entradas deja cada opción de un filtro, para mostrarlo al lado (como Tally). */
export function optionCounts(list: Entry[], f: Filter, accountList: Account[], field: 'account' | 'kind' | 'category' | 'person'): [string, number][] {
  const without = { ...f, [field]: undefined } as Filter;
  const base = filterEntries(list, without, accountList);
  const map = new Map<string, number>();
  for (const e of base) {
    const keys = field === 'account' ? e.accountIds : field === 'kind' ? [e.kind] : field === 'category' ? [e.category] : e.person ? [e.person] : [];
    for (const k of new Set(keys)) map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map].sort((a, b) => b[1] - a[1]);
}

/** Palabras sugeridas mientras se escribe: personas, categorías y cuentas que empiezan igual. */
export function suggestions(list: Entry[], accountList: Account[], query: string, max = 6): string[] {
  const q = plain(query).trim();
  if (!q) return [];
  const pool = new Set<string>();
  for (const e of list) {
    if (e.person) pool.add(e.person);
    pool.add(e.category);
  }
  for (const a of accountList) pool.add(a.name);
  return [...pool].filter((s) => plain(s).includes(q) && plain(s) !== q).slice(0, max);
}

export interface Day {
  key: string;
  at: number;
  entries: Entry[];
}
export interface Month {
  key: string;
  label: string;
  received: number;
  spent: number;
  days: Day[];
}

const dayKey = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Agrupa por mes y día (lo más nuevo primero). «Recibido» y «gastado» no cuentan transferencias, ajustes ni préstamos. */
export function groupByMonth(list: Entry[]): Month[] {
  const months: Month[] = [];
  for (const e of list) {
    const d = new Date(e.at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    let month = months.find((m) => m.key === key);
    if (!month) {
      const label = `${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
      month = { key, label: label.charAt(0).toUpperCase() + label.slice(1), received: 0, spent: 0, days: [] };
      months.push(month);
    }
    if (e.kind === 'ingreso') month.received += e.amount;
    if (e.kind === 'gasto') month.spent += e.amount + e.extra;
    if (e.kind === 'transfer') month.spent += e.extra;
    const dk = dayKey(e.at);
    let day = month.days.find((x) => x.key === dk);
    if (!day) {
      day = { key: dk, at: e.at, entries: [] };
      month.days.push(day);
    }
    day.entries.push(e);
  }
  return months;
}
