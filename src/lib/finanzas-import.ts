/**
 * Finanzas alimentada desde la terminal o Claude (pedido del 2026-12-13): Claude lee los correos del banco (con su conector) y escribe un
 * archivo `finanzas/movimientos.json` (o .csv) en el espacio de trabajo; la app lo importa sin repetir lo que ya está. Puro.
 */
import { categorize, isRepeat, type MoneyKind, type Movement } from './finanzas';

export interface Incoming {
  at: number;
  kind: MoneyKind;
  amount: number;
  who: string;
  category: string;
  account: string;
}

/** La orden que se le da a Claude en la terminal. */
export const CLAUDE_ORDER =
  'Revisa mis correos del banco de este mes y escribe el archivo /workspace/finanzas/movimientos.json con un arreglo JSON. ' +
  'Cada movimiento: {"fecha":"AAAA-MM-DD","hora":"HH:MM" (opcional),"tipo":"gasto" o "ingreso","monto":número entero en pesos,"comercio":"nombre","categoria":"opcional","cuenta":"banco, opcional"}. ' +
  'Una compra con tarjeta es gasto; una transferencia que me llegó es ingreso. No incluyas publicidad, sorteos ni avisos sin monto, y no repitas el mismo movimiento. Solo escribe el archivo y dime cuántos movimientos hay.';

const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function toKind(v: unknown): MoneyKind | null {
  const t = plain(String(v ?? ''));
  if (/^(gasto|egreso|compra|cargo|debito|expense)/.test(t)) return 'gasto';
  if (/^(ingreso|abono|deposito|transferencia recibida|income)/.test(t)) return 'ingreso';
  return null;
}

/** «12.990», «$12.990», «12990,0», 12990 → 12990; null si no es un monto. */
export function toAmount(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
  const t = String(v ?? '').replace(/[$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** «2026-12-05», «2026-12-05T18:22», «05/12/2026» (+ hora) → milisegundos; null si no es una fecha. */
export function toTime(date: unknown, hour?: unknown): number | null {
  const d = String(date ?? '').trim();
  let y: number, m: number, day: number;
  let match = d.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/);
  let hh = 12;
  let mm = 0;
  if (match) {
    [y, m, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (match[4]) [hh, mm] = [Number(match[4]), Number(match[5])];
  } else if ((match = d.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/))) {
    [day, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else return null;
  const h = String(hour ?? '').match(/^(\d{1,2}):(\d{2})/);
  if (h) [hh, mm] = [Number(h[1]), Number(h[2])];
  if (m < 1 || m > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) return null;
  return new Date(y, m - 1, day, hh, mm).getTime();
}

function build(raw: Record<string, unknown>, history: Movement[]): Incoming | null {
  const get = (...names: string[]) => {
    for (const k of Object.keys(raw)) if (names.includes(plain(k))) return raw[k];
    return undefined;
  };
  const amount = toAmount(get('monto', 'importe', 'amount', 'valor', 'total'));
  const at = toTime(get('fecha', 'date', 'dia'), get('hora', 'time'));
  const who = String(get('comercio', 'persona', 'descripcion', 'detalle', 'who', 'merchant', 'glosa') ?? '').trim().slice(0, 80);
  const kind = toKind(get('tipo', 'kind', 'movimiento', 'type')) ?? (Number(get('monto', 'importe', 'amount')) < 0 ? 'gasto' : null);
  if (!amount || at === null || !kind) return null;
  const category = String(get('categoria', 'category') ?? '').trim();
  return { at, kind, amount, who, category: category || categorize(who, kind, history), account: String(get('cuenta', 'banco', 'account') ?? '').trim() };
}

/** Lee un arreglo JSON (o {movimientos:[…]}) o un CSV con encabezados. Devuelve los válidos y cuántas filas no se entendieron. */
export function parseIncoming(text: string, history: Movement[] = []): { items: Incoming[]; skipped: number } {
  const body = text.replace(/^﻿/, '').trim();
  let rows: Record<string, unknown>[] = [];
  if (body.startsWith('[') || body.startsWith('{')) {
    try {
      const data = JSON.parse(body) as unknown;
      const list = Array.isArray(data) ? data : ((data as { movimientos?: unknown }).movimientos ?? []);
      rows = (Array.isArray(list) ? list : []).filter((r): r is Record<string, unknown> => !!r && typeof r === 'object');
    } catch {
      return { items: [], skipped: 0 };
    }
  } else {
    const lines = body.split(/\r?\n/).filter((l) => l.trim());
    const sep = (lines[0] ?? '').includes(';') ? ';' : ',';
    const cells = (l: string) => (l.match(/("([^"]|"")*"|[^;,]*)(?=[;,]|$)/g) ?? []).map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
    void sep;
    const head = cells(lines[0] ?? '');
    rows = lines.slice(1).map((l) => Object.fromEntries(cells(l).map((c, i) => [head[i] ?? `c${i}`, c])));
  }
  const items: Incoming[] = [];
  let skipped = 0;
  for (const r of rows) {
    const it = build(r, history);
    if (it) items.push(it);
    else skipped++;
  }
  return { items, skipped };
}

/** Lo nuevo y lo repetido (por monto, tipo, comercio y hora, como con los avisos del banco). */
export function dedupe(items: Incoming[], existing: Movement[]): { fresh: Incoming[]; repeated: number } {
  const known = [...existing];
  const fresh: Incoming[] = [];
  for (const it of items) {
    const probe = { amount: it.amount, kind: it.kind, who: it.who, at: it.at };
    if (isRepeat(known, probe) || known.some((m) => m.amount === it.amount && m.kind === it.kind && Math.abs(m.at - it.at) < 60_000)) continue;
    fresh.push(it);
    known.push({ id: '', type: 'mov', category: '', account: '', ...probe });
  }
  return { fresh, repeated: items.length - fresh.length };
}
