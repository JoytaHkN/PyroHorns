/**
 * «Pagos del mes» (pedido del 2026-12-25): el catastro de lo que pagas cada mes (luz, agua, arriendo…) para irlo tickeando y saber qué
 * falta. Cuando la sincronización del banco anota un gasto que calza con uno, queda «por validar» con lo que se obtuvo (monto, comercio,
 * el aviso o el correo) y tú lo validas desde la lupa. Puro: estados, coincidencias y totales. El mes es el del calendario (decidido).
 */
import type { Transfer } from './cuentas';
import { pesos, type MoneyRecord, type Movement } from './finanzas';
import { parseMessage, partSize } from './mime';

/** Un pago que se repite cada mes. */
export interface Bill {
  id: string;
  type: 'pago-fijo';
  name: string;
  emoji: string;
  /** Lo de siempre; 0 = variable (cambia cada mes). */
  amount: number;
  /** Día del mes en que vence (1–31; en un mes más corto, su último día). */
  dueDay: number;
  category: string;
  /** La cuenta con la que se paga (de «Cuentas»). */
  accountId?: string;
  /** Palabras para reconocerlo en los avisos del banco y del correo («enel», «aguas andinas»). */
  match: string[];
  order: number;
  /** Desde qué mes cuenta (AAAA-MM): antes no aparece como pendiente. */
  since: string;
  archived?: boolean;
}

/** De dónde salió lo que se muestra en la lupa. */
export interface Evidence {
  source: 'notificacion' | 'correo' | 'historial';
  /** El texto del aviso o del correo (sin HTML), recortado. */
  text: string;
  /** App que avisó (notificación). */
  app?: string;
  from?: string;
  subject?: string;
  /** Fecha del correo o del aviso. */
  date?: number;
  /** Para volver a abrir el correo entero (fase 2): Message-ID, número en el buzón y el buzón. */
  messageId?: string;
  uid?: number;
  mailbox?: string;
  attachments?: { name: string; mime: string; size: number }[];
}

/** El estado de un pago en un mes: pagado (tickeado por ti o validado), por validar (lo encontró la sincronización) o descartado. */
export interface BillTicket {
  id: string;
  type: 'pago-mes';
  billId: string;
  /** AAAA-MM */
  period: string;
  status: 'pagada' | 'por-validar' | 'descartada';
  amount: number;
  /** Cuándo se pagó. */
  at: number;
  /** El movimiento del historial que lo pagó. */
  movementId?: string;
  who?: string;
  source: 'manual' | 'notificacion' | 'correo' | 'historial';
  evidence?: Evidence;
}

export type BillState = 'pagada' | 'por-validar' | 'vencida' | 'vence-pronto' | 'pendiente';

export const BILL_STATES: Record<BillState, { emoji: string; label: string }> = {
  pagada: { emoji: '✅', label: 'Pagada' },
  'por-validar': { emoji: '🔍', label: 'Por validar' },
  vencida: { emoji: '🔴', label: 'Vencida' },
  'vence-pronto': { emoji: '🟠', label: 'Vence pronto' },
  pendiente: { emoji: '⚪', label: 'Pendiente' },
};

/** Días antes del vencimiento en que pasa a «vence pronto» y se avisa. */
export const SOON_DAYS = 3;
/** Texto que se guarda de un aviso o correo. */
export const EVIDENCE_CHARS = 6000;

/** Palabras sugeridas según el nombre (empresas de Chile), para que reconozca el pago sin escribirlas. */
const SUGGESTIONS: [RegExp, string[]][] = [
  [/\bluz\b|electric|enel|cge\b/, ['enel', 'cge', 'chilquinta', 'saesa', 'frontel']],
  [/\bagua\b|sanitari/, ['aguas andinas', 'essbio', 'esval', 'nuevosur', 'aguas del valle', 'smapa']],
  [/\bgas\b/, ['metrogas', 'lipigas', 'abastible', 'gasco']],
  [/internet|fibra|\btv\b|cable|telefon|celular|movil|plan\b/, ['vtr', 'movistar', 'entel', 'wom', 'claro', 'mundo', 'gtd']],
  [/arriendo/, ['arriendo']],
  [/dividendo|hipotec/, ['dividendo', 'hipotecario']],
  [/isapre|salud|fonasa/, ['isapre', 'colmena', 'consalud', 'cruz blanca', 'banmedica', 'vida tres', 'nueva masvida', 'fonasa']],
  [/autopista|tag\b/, ['autopista', 'costanera', 'vespucio', 'autopase', 'tag']],
  [/netflix/, ['netflix']],
  [/spotify/, ['spotify']],
  [/gastos? comun|comunidad|edificio|condominio/, ['gastos comunes', 'comunidad feliz', 'edifito', 'kastor']],
  [/colegio|jardin|universidad|instituto|matricula|arancel/, ['colegio', 'universidad', 'instituto', 'arancel']],
  [/seguro/, ['seguro', 'seguros']],
  [/tarjeta|credito/, ['pago tarjeta', 'tarjeta de credito']],
];

export const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function suggestMatch(name: string): string[] {
  const n = plain(name);
  const found = SUGGESTIONS.filter(([re]) => re.test(n)).flatMap(([, words]) => words);
  return found.length ? [...new Set(found)] : n.length >= 4 ? [n] : [];
}

/** «enel, aguas andinas» → ['enel', 'aguas andinas']. */
export const parseMatch = (text: string): string[] => [...new Set(text.split(/[,;\n]/).map(plain).filter((w) => w.length >= 3))];

export const pad = (n: number): string => String(n).padStart(2, '0');
export const periodOf = (at: number | Date): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export function shiftPeriod(period: string, n: number): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return periodOf(new Date(y, m - 1 + n, 1));
}
export function periodRange(period: string): { from: number; to: number } {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return { from: new Date(y, m - 1, 1).getTime(), to: new Date(y, m, 1).getTime() - 1 };
}
export function periodLabel(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const name = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long' });
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

/** El vencimiento de un pago en un mes: el final de ese día (en un mes corto, el último día del mes). */
export function dueOf(bill: Pick<Bill, 'dueDay'>, period: string): number {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const last = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(Math.max(1, bill.dueDay), last), 23, 59, 59, 999).getTime();
}

export const bills = (records: MoneyRecord[], withArchived = false): Bill[] =>
  records.filter((r): r is Bill => r.type === 'pago-fijo' && (withArchived || !r.archived)).sort((a, b) => a.order - b.order || a.dueDay - b.dueDay);
export const tickets = (records: MoneyRecord[]): BillTicket[] => records.filter((r): r is BillTicket => r.type === 'pago-mes');

/** Los pagos que corresponden a un mes: los activos desde su mes de inicio y, de los archivados, los que tienen algo marcado ese mes. */
export function billsOf(records: MoneyRecord[], period: string): Bill[] {
  const marked = new Set(tickets(records).filter((t) => t.period === period && t.status !== 'descartada').map((t) => t.billId));
  return bills(records, true).filter((b) => b.since <= period && (!b.archived || marked.has(b.id)));
}

/** El ticket que manda en un mes: pagado antes que por validar; los descartados no cuentan. */
export function ticketOf(all: BillTicket[], billId: string, period: string): BillTicket | null {
  const mine = all.filter((t) => t.billId === billId && t.period === period && t.status !== 'descartada');
  return mine.find((t) => t.status === 'pagada') ?? mine.find((t) => t.status === 'por-validar') ?? null;
}

export function billState(bill: Bill, all: BillTicket[], period: string, now: number): { state: BillState; ticket: BillTicket | null; due: number } {
  const ticket = ticketOf(all, bill.id, period);
  const due = dueOf(bill, period);
  if (ticket) return { state: ticket.status === 'pagada' ? 'pagada' : 'por-validar', ticket, due };
  if (now > due) return { state: 'vencida', ticket, due };
  if (due - now <= SOON_DAYS * 86_400_000) return { state: 'vence-pronto', ticket, due };
  return { state: 'pendiente', ticket, due };
}

export interface MonthSummary {
  total: number;
  paid: number;
  toValidate: number;
  overdue: number;
  /** Lo pagado en el mes (montos de los tickets pagados o por validar). */
  paidAmount: number;
  /** Lo que falta de los pagos con monto fijo. */
  missingAmount: number;
  /** Pagos variables que faltan (su monto no se sabe hasta pagarlos). */
  missingVariable: number;
}

export function monthSummary(records: MoneyRecord[], period: string, now: number): MonthSummary {
  const all = tickets(records);
  const out: MonthSummary = { total: 0, paid: 0, toValidate: 0, overdue: 0, paidAmount: 0, missingAmount: 0, missingVariable: 0 };
  for (const b of billsOf(records, period)) {
    const s = billState(b, all, period, now);
    out.total++;
    if (s.state === 'pagada') out.paid++;
    if (s.state === 'por-validar') out.toValidate++;
    if (s.state === 'vencida') out.overdue++;
    if (s.ticket) out.paidAmount += s.ticket.amount;
    else if (b.amount) out.missingAmount += b.amount;
    else out.missingVariable++;
  }
  return out;
}

/** ¿Alguna palabra del pago aparece en el texto? Como palabra entera al inicio y al final («gas» no calza con «gasolina»). */
export function mentions(bill: Pick<Bill, 'match'>, haystack: string): boolean {
  const text = ` ${plain(haystack).replace(/[^a-z0-9ñ]+/g, ' ')} `;
  return bill.match.some((w) => {
    const word = plain(w).replace(/[^a-z0-9ñ]+/g, ' ').trim();
    return word.length >= 3 && text.includes(` ${word} `);
  });
}

/** Qué tanto se parece un monto al de siempre (0 = igual). Los variables no se comparan. */
const gapOf = (bill: Bill, amount: number) => (bill.amount ? Math.abs(amount - bill.amount) / bill.amount : 0.5);

/** ¿El monto difiere bastante del de siempre? Para avisarlo en la lupa. */
export const unusualAmount = (bill: Bill, amount: number): boolean => !!bill.amount && gapOf(bill, amount) > 0.25;

/**
 * Para un gasto, el pago del mes que calza y en qué mes: el del gasto, o el siguiente si ese ya está y el próximo vence dentro de 20 días
 * (se pagó por adelantado). null si no calza con ninguno o ya están todos.
 */
export function matchMovement(records: MoneyRecord[], m: Movement, text = ''): { bill: Bill; period: string } | null {
  if (m.kind !== 'gasto') return null;
  const all = tickets(records);
  // Un movimiento ya usado (en cualquier pago, también descartado) no se vuelve a proponer para ese pago.
  if (all.some((t) => t.movementId === m.id && t.status !== 'descartada')) return null;
  const refused = new Set(all.filter((t) => t.movementId === m.id && t.status === 'descartada').map((t) => t.billId));
  const own = periodOf(m.at);
  const haystack = `${m.who} ${text}`;
  const candidates = bills(records).filter((b) => !refused.has(b.id) && b.match.length && mentions(b, haystack));
  let best: { bill: Bill; period: string; score: number } | null = null;
  for (const bill of candidates) {
    for (const period of [own, shiftPeriod(own, 1)]) {
      if (bill.since > period || ticketOf(all, bill.id, period)) continue;
      if (period !== own && dueOf(bill, period) - m.at > 20 * 86_400_000) continue;
      const score = gapOf(bill, m.amount) + (period === own ? 0 : 0.1);
      if (!best || score < best.score) best = { bill, period, score };
      break;
    }
  }
  return best ? { bill: best.bill, period: best.period } : null;
}

/** Un pago de la tarjeta (la transferencia que anotó un aviso) visto como un gasto, para que calce con un pago del mes como «Tarjeta de crédito». */
const paymentAsExpense = (t: Transfer): Movement => ({ id: t.id, type: 'mov', kind: 'gasto', amount: t.amount, category: 'Transferencias', who: 'Pago de tarjeta de crédito', account: '', at: t.at, ...(t.archived ? { archived: true } : {}) });

/**
 * Los tickets «por validar» que faltan: revisa los gastos (y los pagos de la tarjeta) del mes anterior y del actual que no estén ligados a
 * ningún pago. `evidenceOf` da lo que se guardó del aviso o del correo de ese movimiento (si se sabe).
 */
export function pendingMatches(records: MoneyRecord[], now: number, evidenceOf: (movementId: string) => { evidence: Evidence; text: string } | undefined, makeId: () => string): BillTicket[] {
  if (!bills(records).length) return [];
  const from = periodRange(shiftPeriod(periodOf(now), -1)).from;
  const out: BillTicket[] = [];
  let working = records;
  const list = records
    .flatMap((r) => (r.type === 'mov' && r.kind === 'gasto' ? [r] : r.type === 'transfer' && r.cardPayment ? [paymentAsExpense(r)] : []))
    .filter((m) => !m.archived && m.at >= from && m.at <= now + 86_400_000)
    .sort((a, b) => a.at - b.at);
  for (const m of list) {
    const known = evidenceOf(m.id);
    const hit = matchMovement(working, m, known?.text ?? '');
    if (!hit) continue;
    const ticket: BillTicket = {
      id: makeId(),
      type: 'pago-mes',
      billId: hit.bill.id,
      period: hit.period,
      status: 'por-validar',
      amount: m.amount + (m.extra ?? 0),
      at: m.at,
      movementId: m.id,
      who: m.who,
      source: known?.evidence.source ?? 'historial',
      ...(known ? { evidence: known.evidence } : {}),
    };
    out.push(ticket);
    // El siguiente gasto ya ve este ticket (dos avisos del mismo pago no crean dos).
    working = [...working, ticket];
  }
  return out;
}

/** Lo que se guarda de una notificación del banco o de la app de correo. La primera línea es el paquete de la app si vino de un banco. */
export function noticeEvidence(text: string, at: number): Evidence {
  const lines = text.split('\n');
  const app = /^[a-z][\w]*(\.[\w]+)+$/i.test(lines[0] ?? '') ? lines[0] : undefined;
  return { source: 'notificacion', text: (app ? lines.slice(1) : lines).join('\n').slice(0, EVIDENCE_CHARS), date: at, ...(app ? { app } : {}) };
}

/** Lo que se guarda de un correo: remitente, asunto, fecha, su texto y la lista de adjuntos, y cómo volver a abrirlo. */
export function mailEvidence(raw: string, at: number, uid?: number, mailbox?: string): { evidence: Evidence; text: string } {
  const mail = parseMessage(raw);
  const text = mail.text.slice(0, EVIDENCE_CHARS);
  return {
    text: `${mail.subject}\n${mail.text}`,
    evidence: {
      source: 'correo',
      text,
      date: mail.date || at,
      ...(mail.from ? { from: mail.from } : {}),
      ...(mail.subject ? { subject: mail.subject } : {}),
      ...(mail.messageId ? { messageId: mail.messageId } : {}),
      ...(uid !== undefined ? { uid } : {}),
      ...(mailbox ? { mailbox } : {}),
      ...(mail.attachments.length ? { attachments: mail.attachments.map((a) => ({ name: a.filename || a.type, mime: a.type, size: partSize(a) })) } : {}),
    },
  };
}

/** Los avisos de vencimiento: el día que vence pronto a las 9, para los pagos aún sin pagar de este mes y del siguiente. */
export function billNotices(records: MoneyRecord[], now: Date): { id: string; title: string; text: string; at: number; daily: false; route: string }[] {
  const all = tickets(records);
  const out: { id: string; title: string; text: string; at: number; daily: false; route: string }[] = [];
  const cur = periodOf(now);
  for (const period of [cur, shiftPeriod(cur, 1)]) {
    for (const b of billsOf(records, period)) {
      if (ticketOf(all, b.id, period)) continue;
      const due = new Date(dueOf(b, period));
      const warn = new Date(due.getFullYear(), due.getMonth(), due.getDate() - SOON_DAYS + 1, 9, 0, 0, 0).getTime();
      const dueMorning = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9, 0, 0, 0).getTime();
      const at = warn > now.getTime() + 30_000 ? warn : dueMorning > now.getTime() + 30_000 ? dueMorning : 0;
      if (!at) continue;
      const day = due.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric' });
      out.push({ id: `fin-pago-${b.id}-${period}`, title: `${b.emoji} Vence ${b.name}`, text: `Vence el ${day}${b.amount ? ` · ${pesos(b.amount)}` : ''}. Márcalo en Pagos cuando lo pagues.`, at, daily: false, route: '/finanzas?tab=pagos' });
    }
  }
  return out;
}
