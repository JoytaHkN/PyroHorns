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
  /** Los 4 últimos dígitos de la tarjeta, si el movimiento los trae («1234»); vacío si no. */
  card: string;
  /** El agente identificó que el gasto fue con crédito, aunque faltaran los 4 dígitos. */
  creditCard: boolean;
  place: string;
  detail: string;
}

const FIELDS =
  'Cada movimiento: {"fecha":"AAAA-MM-DD","hora":"HH:MM","tipo":"gasto" o "ingreso","monto":número entero en pesos,"comercio":"nombre del local","comuna":"comuna o ciudad si la sabes","detalle":"qué se compró, si hay boleta o detalle (lista corta)","categoria":"opcional","cuenta":"banco","medio_pago":"tarjeta de crédito, débito, cuenta o efectivo si el aviso lo dice","tarjeta":"4 últimos dígitos de la tarjeta, solo si el aviso los trae"}. ' +
  'Una compra con tarjeta es gasto; una transferencia que me llegó es ingreso. Incluye la hora exacta de cada compra. No incluyas publicidad, sorteos ni avisos sin monto, y no repitas el mismo movimiento.';

/** «del 25 de noviembre al 24 de diciembre de 2026» a partir de dos fechas (milisegundos). */
export function periodText(from: number, to: number): string {
  const day = (t: number) => new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
  return `del ${day(from)} al ${day(to)} de ${new Date(to).getFullYear()}`;
}

/** La orden para un agente con acceso a archivos (Claude Code, Codex): escribe el archivo. */
export const claudeOrder = (period: string): string =>
  `Revisa mis correos del banco (y las boletas electrónicas de las tiendas, si hay) ${period} y escribe el archivo /workspace/finanzas/movimientos.json con un arreglo JSON. ` +
  `${FIELDS} Solo escribe el archivo y dime cuántos movimientos hay.`;

/** La orden para la aplicación de ChatGPT, Gemini o cualquier chat: contesta con el JSON, que se copia y se importa. */
export const chatOrder = (period: string): string =>
  `Revisa mis correos del banco (y las boletas electrónicas de las tiendas, si hay) ${period} y contéstame SOLO con un arreglo JSON dentro de un bloque de código, sin explicaciones. ${FIELDS}`;

/** Saca el arreglo JSON de lo que contestó un chat (con o sin bloque de código y texto alrededor). */
export function extractJson(text: string): string | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1] ?? text;
  const from = fenced.indexOf('[');
  const to = fenced.lastIndexOf(']');
  if (from < 0 || to <= from) return null;
  const body = fenced.slice(from, to + 1);
  try {
    return Array.isArray(JSON.parse(body)) ? body : null;
  } catch {
    return null;
  }
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export type Agent = 'claude' | 'codex';

/** La orden de terminal que lo hace todo sin preguntar: crea la carpeta, corre el agente y deja el archivo. */
export function agentCommand(agent: Agent, period = 'de este mes'): string {
  const run =
    agent === 'claude'
      ? `claude -p ${quote(claudeOrder(period))} --permission-mode acceptEdits --allowedTools Write Read "Bash(mkdir:*)" mcp__claude_ai_Microsoft_365 mcp__claude_ai_Gmail mcp__claude_ai_Google_Calendar`
      : `codex exec --skip-git-repo-check -s workspace-write ${quote(claudeOrder(period))}`;
  return `command -v ${agent} >/dev/null || { echo "FALTA ${agent}"; exit 3; }; mkdir -p /workspace/finanzas && cd /workspace && ${run} 2>&1 | tail -n 40`;
}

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
  const items = get('detalle', 'items', 'productos', 'compra', 'detail', 'articulos');
  const detail = (Array.isArray(items) ? items.map((i) => (typeof i === 'object' && i ? Object.values(i as Record<string, unknown>).join(' ') : String(i))).join('; ') : String(items ?? '')).trim().slice(0, 600);
  const payment = plain([String(get('medio_pago', 'metodo_pago', 'forma_pago', 'payment_method') ?? ''), detail, who].join(' '));
  return {
    at,
    kind,
    amount,
    who,
    category: category || categorize(who, kind, history),
    account: String(get('cuenta', 'banco', 'account') ?? '').trim(),
    card: String(get('tarjeta', 'card') ?? '').match(/(\d{4})\D*$/)?.[1] ?? '',
    creditCard: /tarjeta\s+de\s+credito|\btc\b/.test(payment),
    place: String(get('comuna', 'ciudad', 'lugar', 'sucursal', 'place') ?? '').trim().slice(0, 60),
    detail,
  };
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
    const cellRe = sep === ';'
      ? /("([^"]|"")*"|[^;]*)(?=;|$)/g
      : /("([^"]|"")*"|[^,]*)(?=,|$)/g;
    const cells = (l: string) => (l.match(cellRe) ?? []).map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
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
