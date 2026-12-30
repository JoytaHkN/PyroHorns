/**
 * Finanzas como Tally (pedido del 2026-12-12; Tally es MIT y se hizo de nuevo, sin copiar su código): cuentas con saldo, transferencias,
 * ajustes de saldo, préstamos por persona y patrimonio. Puro: todo se calcula desde los registros guardados, solo en pesos chilenos.
 * El saldo de una cuenta no se guarda: es su saldo inicial más todo lo que se anotó en ella.
 */
import type { CardPayment, Movement, MoneyRecord } from './finanzas';

export type AccountKind = 'banco' | 'billetera' | 'efectivo' | 'credito' | 'ahorro' | 'otra';

export const ACCOUNT_KINDS: { id: AccountKind; label: string; emoji: string }[] = [
  { id: 'banco', label: 'Cuenta de banco', emoji: '🏦' },
  { id: 'billetera', label: 'Billetera digital', emoji: '📱' },
  { id: 'efectivo', label: 'Efectivo', emoji: '💵' },
  { id: 'credito', label: 'Tarjeta de crédito', emoji: '💳' },
  { id: 'ahorro', label: 'Ahorro', emoji: '🐷' },
  { id: 'otra', label: 'Otra', emoji: '👛' },
];

export interface Account {
  id: string;
  type: 'cuenta';
  name: string;
  kind: AccountKind;
  /**
   * Lo que tenía al crearla. En una tarjeta de crédito es su cupo disponible (lo que le queda por gastar, como lo muestra el banco): cada compra
   * lo baja y cada pago lo sube. Una tarjeta anotada a la antigua, con lo que debe en negativo, sigue funcionando.
   */
  start: number;
  order: number;
  archived?: boolean;
  /**
   * Los 4 últimos dígitos de sus tarjetas (débito, crédito, adicional…). Los avisos del banco los traen: así cada compra que llega sola
   * cae en esta cuenta y baja su saldo, aunque el banco tenga varias.
   */
  cards?: string[];
  /** Solo en tarjetas de crédito: el cupo total. Con él, Patrimonio calcula lo que debes (cupo total menos cupo disponible). */
  limit?: number;
}

/** Entre cuentas propias: nunca cuenta como gasto. El cargo (comisión del cajero, por ejemplo) sale de la cuenta de origen y sí es gasto. */
export interface Transfer {
  id: string;
  type: 'transfer';
  /** La cuenta de donde sale. Vacío en un pago de tarjeta anotado por un aviso que no nombra una cuenta registrada. */
  from: string;
  /** La cuenta a donde entra (en un pago de tarjeta, la tarjeta: su cupo disponible sube). Vacío si el aviso no nombra una tarjeta registrada. */
  to: string;
  amount: number;
  charge?: number;
  at: number;
  archived?: boolean;
  /** Lo anotó un aviso del banco que paga la tarjeta de crédito. Se puede abrir y elegir las cuentas que falten. */
  cardPayment?: true;
}

/** «Mi cuenta no coincide»: se escribe lo que de verdad hay y se guarda la diferencia. */
export interface Adjust {
  id: string;
  type: 'ajuste';
  account: string;
  diff: number;
  at: number;
  archived?: boolean;
}

export interface LoanDraw {
  id: string;
  amount: number;
  at: number;
  /** Fecha en que debe devolverse. */
  due?: number;
  /** La cuenta por donde entró (si lo pediste) o salió (si lo prestaste). */
  account?: string;
}

export interface LoanPayment {
  id: string;
  amount: number;
  at: number;
  account?: string;
}

/** `debo`: te prestaron a ti. `me-deben`: tú prestaste. */
export interface Loan {
  id: string;
  type: 'prestamo';
  person: string;
  direction: 'debo' | 'me-deben';
  draws: LoanDraw[];
  payments: LoanPayment[];
  /** Cerrado: `pagado` (se devolvió todo) o `perdonado` (se dio por perdido lo que faltaba). */
  closed?: 'pagado' | 'perdonado';
  at: number;
}

/** Algo que tienes y vale plata, fuera de las cuentas (un computador, oro…). */
export interface Asset {
  id: string;
  type: 'activo';
  name: string;
  value: number;
  emoji: string;
  archived?: boolean;
}

export const accounts = (records: MoneyRecord[], withArchived = false): Account[] =>
  records.filter((r): r is Account => r.type === 'cuenta' && (withArchived || !r.archived)).sort((a, b) => a.order - b.order);
export const transfers = (records: MoneyRecord[]): Transfer[] => records.filter((r): r is Transfer => r.type === 'transfer');
export const adjustments = (records: MoneyRecord[]): Adjust[] => records.filter((r): r is Adjust => r.type === 'ajuste');
export const loans = (records: MoneyRecord[]): Loan[] => records.filter((r): r is Loan => r.type === 'prestamo').sort((a, b) => b.at - a.at);
export const assets = (records: MoneyRecord[], withArchived = false): Asset[] => records.filter((r): r is Asset => r.type === 'activo' && (withArchived || !r.archived));

/** Lo que un movimiento suma o resta a su cuenta: el gasto lleva su cargo. */
export const movementDelta = (m: Movement): number => (m.kind === 'ingreso' ? m.amount : -(m.amount + (m.extra ?? 0)));

/** Lo que los préstamos suman o restan a una cuenta. */
function loanDelta(id: string, list: Loan[]): number {
  let n = 0;
  for (const l of list) {
    const sign = l.direction === 'debo' ? 1 : -1;
    for (const d of l.draws) if (d.account === id) n += sign * d.amount;
    for (const p of l.payments) if (p.account === id) n -= sign * p.amount;
  }
  return n;
}

/** Saldo actual de una cuenta. */
export function balance(id: string, records: MoneyRecord[]): number {
  const account = records.find((r): r is Account => r.type === 'cuenta' && r.id === id);
  if (!account) return 0;
  let n = account.start;
  for (const r of records) {
    if (r.type === 'mov' && r.accountId === id) n += movementDelta(r);
    else if (r.type === 'transfer') {
      if (r.from === id) n -= r.amount + (r.charge ?? 0);
      if (r.to === id) n += r.amount;
    } else if (r.type === 'ajuste' && r.account === id) n += r.diff;
  }
  return n + loanDelta(id, loans(records));
}

/** Lo que hay que anotar para que la cuenta quede en `real`: la diferencia con lo que figura. */
export const adjustmentFor = (id: string, real: number, records: MoneyRecord[]): number => real - balance(id, records);

/** ¿Este cambio deja la cuenta bajo cero? (Las tarjetas de crédito pueden deber.) */
export function overdraws(id: string, delta: number, records: MoneyRecord[]): boolean {
  const account = records.find((r): r is Account => r.type === 'cuenta' && r.id === id);
  if (!account || account.kind === 'credito' || delta >= 0) return false;
  return balance(id, records) + delta < 0;
}

export function emojiOfAccount(a: Pick<Account, 'kind'>): string {
  return ACCOUNT_KINDS.find((k) => k.id === a.kind)?.emoji ?? '👛';
}

/** La cuenta cuyo nombre es (o empieza como) el banco que dice un aviso: así lo que llega solo cae en su cuenta. */
export function accountFor(records: MoneyRecord[], bank: string): Account | undefined {
  const norm = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const name = norm(bank);
  if (!name) return undefined;
  return accounts(records).find((a) => norm(a.name) === name) ?? accounts(records).find((a) => norm(a.name).startsWith(name) || name.startsWith(norm(a.name)));
}

/** «1234» o «1234, 5678» → los grupos de 4 cifras, sin repetir (vacío da []). null si algún grupo no tiene exactamente 4 cifras. */
export function parseCards(text: string): string[] | null {
  const groups = text.split(/\D+/).filter(Boolean);
  if (groups.some((g) => g.length !== 4)) return null;
  return [...new Set(groups)];
}

/** La cuenta que ya tiene registrada esa tarjeta (con `except`, sin contar a esa cuenta). Incluye las archivadas. */
export const cardOwner = (records: MoneyRecord[], card: string, except?: string): Account | undefined =>
  accounts(records, true).find((a) => a.id !== except && a.cards?.includes(card));

/**
 * La cuenta de la tarjeta o de la cuenta que nombra un aviso, por sus 4 últimos dígitos (con varios, vale el primero que esté registrado).
 * Una cuenta archivada no recibe nada.
 */
export function accountForCard(records: MoneyRecord[], cards: readonly string[]): Account | undefined {
  const live = accounts(records);
  for (const card of cards) {
    const found = live.find((a) => a.cards?.includes(card));
    if (found) return found;
  }
  return undefined;
}

/**
 * La cuenta a la que va lo que avisa el banco: primero la de la tarjeta o cuenta que nombra (sus 4 dígitos) y, si no hay, la que se llama como
 * el banco. Una cuenta que declaró sus dígitos solo recibe lo suyo: si el aviso trae otros, no se le descuenta por llamarse como el banco.
 */
export function accountForNotice(records: MoneyRecord[], bank: string, cards: readonly string[], creditCard = false): Account | undefined {
  const byCard = accountForCard(records, cards);
  if (byCard) return byCard;
  if (creditCard) {
    // Si el aviso trae 4 dígitos que no son de ninguna tarjeta registrada, es otra tarjeta: no vale una que ya tenga los suyos anotados.
    const fits = (a: Account) => a.kind === 'credito' && !(cards.length && a.cards?.length);
    const named = accountFor(records, bank);
    if (named && fits(named)) return named;
    const creditCards = accounts(records).filter(fits);
    // Sin dígitos solo es seguro elegir cuando hay una única tarjeta de crédito registrada.
    return creditCards.length === 1 ? creditCards[0] : undefined;
  }
  const byName = accountFor(records, bank);
  return cards.length && byName?.cards?.length ? undefined : byName;
}

/**
 * La notificación llegó recortada y se anotó sin saber la tarjeta; ahora llega el correo completo, que sí la trae. Devuelve el movimiento con
 * su cuenta, o null si no hay nada que cambiar. Solo corrige lo que la app misma había adivinado (sin cuenta, o la que se llama como el
 * banco): si el usuario eligió otra cuenta, se respeta.
 */
export function relinkToCard(m: Movement, byCard: Account, records: MoneyRecord[], bank: string): Movement | null {
  if (m.accountId === byCard.id) return null;
  if (m.accountId && m.accountId !== accountFor(records, bank)?.id) return null;
  return { ...m, account: m.account || bank, accountId: byCard.id };
}

/** `add`: es nuevo; `update`: ya estaba y el aviso completa una cuenta que le faltaba; `repeat`: ya estaba (`transfer` es el que está). */
export type PaymentPlan = { action: 'add' | 'update' | 'repeat'; transfer: Transfer };

/** Media hora, o el mismo día, cuentan como el mismo momento: la notificación y el correo del mismo pago llegan con minutos de diferencia. */
const sameMoment = (a: number, b: number): boolean => Math.abs(a - b) < 30 * 60_000 || new Date(a).toDateString() === new Date(b).toDateString();

/**
 * Qué hacer con el aviso del banco que dice que se pagó la tarjeta de crédito: una transferencia de la cuenta de donde salió la plata a la
 * tarjeta (su cupo disponible sube; no es un gasto, las compras ya contaron cuando se hicieron). Cada punta se busca por sus 4 últimos dígitos
 * (la cuenta de origen, también por el nombre del banco) y queda vacía si no es una cuenta registrada: el pago se anota igual y se completa
 * al abrirlo. Si ya está (la notificación y el correo son el mismo pago, o lo anotaste a mano), no se repite; si el segundo aviso trae una
 * cuenta que al primero le faltaba, se completa.
 */
export function planCardPayment(records: MoneyRecord[], p: CardPayment, at: number, id: string): PaymentPlan {
  const to = (p.card && accountForCard(records, [p.card])?.id) || '';
  // La plata no sale de otra tarjeta de crédito: una cuenta así, aunque se llame como el banco, no es el origen.
  const origin = accountForNotice(records, p.account, p.from ? [p.from] : []);
  const from = origin && origin.kind !== 'credito' && origin.id !== to ? origin.id : '';
  // Una punta que el aviso nombra pero no está registrada solo puede ser la de un pago que tampoco la tenía; si el aviso no la nombra (recortado), vale cualquiera.
  const compatible = (named: string, known: string, was: string): boolean => (known ? !was || was === known : named ? !was : true);
  // La notificación recortada se anotó con la cuenta que se llama como el banco (una suposición); el correo trae los dígitos de la cuenta de verdad.
  const guessed = accountFor(records, p.account)?.id;
  const corrects = (x: Transfer): boolean => !!x.cardPayment && !!p.from && !!from && !!x.from && x.from !== from && x.from === guessed;
  const same = transfers(records).find(
    (x) =>
      x.amount === p.amount &&
      sameMoment(x.at, at) &&
      compatible(p.card, to, x.to) &&
      (compatible(p.from, from, x.from) || corrects(x)) &&
      // Uno anotado a mano solo es el mismo pago si va a la misma tarjeta.
      (x.cardPayment || (!!to && x.to === to)),
  );
  if (same) {
    const filled: Transfer = { ...same, from: corrects(same) ? from : same.from || from, to: same.to || to };
    return same.cardPayment && (filled.from !== same.from || filled.to !== same.to) ? { action: 'update', transfer: filled } : { action: 'repeat', transfer: same };
  }
  return { action: 'add', transfer: { id, type: 'transfer', from, to, amount: p.amount, at, cardPayment: true } };
}

/**
 * Lo que se lee bajo el nombre de la cuenta: «Tarjeta terminada en 1234» (o «Tarjetas terminadas en 1234 y 5678»); en una cuenta de banco, que
 * puede ser el número de la cuenta o el de su tarjeta de débito, «Terminada en 1234». Vacío si no tiene.
 */
export function cardsLabel(a: Pick<Account, 'cards'> & Partial<Pick<Account, 'kind'>>): string {
  const cards = a.cards ?? [];
  if (!cards.length) return '';
  const one = cards.length === 1;
  const noun = a.kind === 'banco' ? '' : one ? 'tarjeta ' : 'tarjetas ';
  const text = `${noun}${one ? 'terminada' : 'terminadas'} en ${one ? cards[0] : `${cards.slice(0, -1).join(', ')} y ${cards[cards.length - 1]}`}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Cuánto queda por devolver en un préstamo (0 si está cerrado). */
export function remaining(loan: Loan): number {
  if (loan.closed) return 0;
  return Math.max(0, loan.draws.reduce((n, d) => n + d.amount, 0) - loan.payments.reduce((n, p) => n + p.amount, 0));
}

/** Lo que pagaste de más (hay que decidir qué hacer con eso). */
export const overpaid = (loan: Loan): number => Math.max(0, loan.payments.reduce((n, p) => n + p.amount, 0) - loan.draws.reduce((n, d) => n + d.amount, 0));

export interface DrawLeft {
  draw: LoanDraw;
  left: number;
}

/** Cada entrega con lo que falta de ella: los pagos se aplican primero a la que vence antes. */
export function drawsLeft(loan: Loan): DrawLeft[] {
  const order = [...loan.draws].sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.at - b.at);
  let paid = loan.payments.reduce((n, p) => n + p.amount, 0);
  return order.map((draw) => {
    const used = Math.min(draw.amount, paid);
    paid -= used;
    return { draw, left: loan.closed ? 0 : draw.amount - used };
  });
}

/** La próxima fecha de pago de lo que falta (la de la entrega no pagada que vence antes). */
export function nextDue(loan: Loan): number | undefined {
  return drawsLeft(loan).find((d) => d.left > 0 && d.draw.due !== undefined)?.draw.due;
}

export interface NetWorth {
  accounts: number;
  assets: number;
  /** Lo que te deben. */
  owedToMe: number;
  /** Lo que debes (préstamos y tarjetas de crédito en rojo). */
  iOwe: number;
  total: number;
}

export function netWorth(records: MoneyRecord[]): NetWorth {
  let cash = 0;
  let cards = 0;
  for (const a of accounts(records)) {
    const b = balance(a.id, records);
    // El saldo de una tarjeta es su cupo disponible: no es plata tuya. Lo que debes es lo usado del cupo (con el cupo total) o,
    // sin él, solo lo que quedó bajo cero (una tarjeta anotada a la antigua, con su deuda en negativo).
    if (a.kind === 'credito') cards += Math.max(0, a.limit !== undefined ? a.limit - b : -b);
    else cash += b;
  }
  const things = assets(records).reduce((n, a) => n + a.value, 0);
  const owedToMe = loans(records).filter((l) => l.direction === 'me-deben').reduce((n, l) => n + remaining(l), 0);
  const iOwe = loans(records).filter((l) => l.direction === 'debo').reduce((n, l) => n + remaining(l), 0) + cards;
  return { accounts: cash, assets: things, owedToMe, iOwe, total: cash + things + owedToMe - iOwe };
}
