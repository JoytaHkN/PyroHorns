import { payMonth, spendingIn } from './resumen';

/**
 * Finanzas (la idea de Tally: anotar con un toque y ver en qué se va), con los correos del banco como fuente. Puro: lectura de
 * los correos, categorías, totales y avisos. Montos en pesos, sin decimales.
 */
export type MoneyKind = 'gasto' | 'ingreso';

export interface Movement {
  id: string;
  type: 'mov';
  kind: MoneyKind;
  amount: number;
  category: string;
  /** Comercio o persona. */
  who: string;
  /** Banco o cuenta; vacío si se anotó a mano. */
  account: string;
  at: number;
  /** La cuenta (de «Cuentas») de donde sale o a donde entra. Sin ella, el movimiento no toca ningún saldo. */
  accountId?: string;
  /** Cargo sobre un gasto (IVA, propina, comisión): sale de la misma cuenta y cuenta como gasto de la misma categoría. */
  extra?: number;
  /** Comuna o ciudad donde se compró. */
  place?: string;
  /** Qué se compró (productos, boleta). */
  detail?: string;
  /** Archivado: sale de la lista del historial pero sigue contando en saldos y totales. */
  archived?: boolean;
}

export interface Budget {
  id: string;
  type: 'presupuesto';
  category: string;
  amount: number;
}

export type MoneyRecord =
  | Movement
  | Budget
  | import('./cuentas').Account
  | import('./cuentas').Transfer
  | import('./cuentas').Adjust
  | import('./cuentas').Loan
  | import('./cuentas').Asset
  | import('./pagos').Bill
  | import('./pagos').BillTicket;

export const CATEGORIES: Record<MoneyKind, { id: string; emoji: string }[]> = {
  gasto: [
    { id: 'Supermercado', emoji: '🛒' }, { id: 'Comida fuera', emoji: '🍔' }, { id: 'Transporte', emoji: '🚌' }, { id: 'Cuentas del hogar', emoji: '💡' },
    { id: 'Suscripciones', emoji: '🔁' }, { id: 'Salud', emoji: '💊' }, { id: 'Estudio', emoji: '🎓' }, { id: 'Compras', emoji: '🛍️' },
    { id: 'Ocio', emoji: '🎮' }, { id: 'Transferencias', emoji: '↔️' }, { id: 'Efectivo', emoji: '💵' }, { id: 'Cargos', emoji: '🧾' }, { id: 'Otros', emoji: '📦' },
  ],
  ingreso: [{ id: 'Sueldo', emoji: '💼' }, { id: 'Transferencias', emoji: '↔️' }, { id: 'Otros', emoji: '📦' }],
};

export const emojiFor = (category: string): string => [...CATEGORIES.gasto, ...CATEGORIES.ingreso].find((c) => c.id === category)?.emoji ?? '📦';

const RULES: [string, RegExp][] = [
  ['Supermercado', /lider|jumbo|unimarc|santa isabel|tottus|acuenta|mayorista|super ?mercado|minimarket|almacen/],
  ['Comida fuera', /mcdonald|burger|kfc|pizza|sushi|restaur|cafe|starbucks|rappi|pedidos ?ya|uber ?eats|doggis|juan maestro/],
  ['Transporte', /copec|shell|petrobras|aramco|uber|cabify|didi|metro|bip|autopista|peaje|estacionamiento|turbus|pullman/],
  ['Cuentas del hogar', /enel|cge|chilquinta|aguas |essbio|esval|metrogas|lipigas|abastible|gasco|vtr|movistar|entel|wom|claro|mundo pacifico|gtd|arriendo/],
  ['Suscripciones', /netflix|spotify|youtube|disney|hbo|\bmax\b|prime video|amazon prime|google one|icloud|openai|chatgpt|claude|anthropic/],
  ['Salud', /farmacia|cruz verde|salcobrand|ahumada|clinica|hospital|dental|isapre|fonasa|optica/],
  ['Estudio', /iplacex|universidad|instituto|colegio|libreria|udemy|coursera|platzi/],
  ['Ocio', /steam|playstation|xbox|nintendo|cine|hoyts|cinemark|ticket/],
  ['Compras', /falabella|paris|ripley|hites|abcdin|sodimac|easy|mercado ?libre|aliexpress|shein|temu|amazon|tienda/],
  ['Efectivo', /giro|cajero|redbanc/],
];

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** La categoría de un comercio: primero lo que el usuario ya eligió para él; después, las reglas. */
export function categorize(who: string, kind: MoneyKind, history: Movement[] = []): string {
  const name = plain(who).trim();
  const before = name ? [...history].reverse().find((m) => m.kind === kind && plain(m.who).trim() === name) : undefined;
  if (before) return before.category;
  if (kind === 'ingreso') return /sueldo|remuneracion|honorario/.test(name) ? 'Sueldo' : name ? 'Transferencias' : 'Otros';
  return RULES.find(([, re]) => re.test(name))?.[0] ?? 'Otros';
}

const BANKS: [string, RegExp][] = [
  ['BancoEstado', /banco ?estado|cuenta ?rut/], ['Banco de Chile', /banco de chile|bancochile|edwards/], ['Santander', /santander/], ['BCI', /\bbci\b|mach\b/],
  ['Itaú', /\bitau\b/], ['Scotiabank', /scotiabank/], ['BICE', /\bbice\b/], ['Falabella', /banco falabella|\bcmr\b/], ['Ripley', /banco ripley/],
  ['Tenpo', /tenpo/], ['Mercado Pago', /mercado ?pago/], ['Copec Pay', /copec ?pay/], ['Coopeuch', /coopeuch/],
];

/** Quita cabeceras, codificaciones y etiquetas de un .eml o de un correo en HTML. */
export function emailText(raw: string): string {
  let text = raw.replace(/\r/g, '');
  const encodedBlocks = [...text.matchAll(/Content-Transfer-Encoding:\s*base64[^\n]*(?:\n[^\n]+)*\n\n([A-Za-z0-9+/=\n]+)/gi)];
  for (const [, block] of encodedBlocks) {
    try {
      const bytes = atob(block!.replace(/\n/g, ''));
      text = text.replace(block!, `\n${decodeURIComponent([...bytes].map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''))}\n`);
    } catch {
      // Un adjunto binario: se deja como está.
    }
  }
  if (/quoted-printable/i.test(text)) {
    text = text.replace(/=\n/g, '').replace(/(?:=[0-9A-F]{2})+/g, (run) => {
      try {
        return decodeURIComponent(run.replace(/=/g, '%'));
      } catch {
        // Correos en latin-1: cada byte es su letra.
        return run.replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
      }
    });
  }
  return text
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/tr|\/div|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[a-z/!][^>]*>/gi, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&aacute;/g, 'á').replace(/&eacute;/g, 'é').replace(/&iacute;/g, 'í').replace(/&oacute;/g, 'ó').replace(/&uacute;/g, 'ú').replace(/&ntilde;/g, 'ñ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export interface ParsedMail {
  kind: MoneyKind;
  amount: number;
  who: string;
  /** Vacío si no se reconoce el banco. */
  account: string;
  at: number | null;
  /**
   * Los 4 últimos dígitos con que el aviso nombra la tarjeta o la cuenta («Tarjeta de Crédito ****1234», «con cargo a Cuenta ****5678»),
   * en el orden en que salen. Vacío si no trae ninguno.
   */
  cards: string[];
  /** El aviso dice que la compra fue con tarjeta de crédito, aunque no traiga sus 4 dígitos. */
  creditCard: boolean;
}

/** Lo que va entre «tarjeta» o «cuenta» y los 4 dígitos: una máscara («****», «xxxx-», «••••») o «terminada en», «terminación», «últimos 4 dígitos». */
const CARD_RE =
  /(tarjeta|cuenta|visa|mastercard|amex|cmr|\btc\b)[^$]{0,60}?(?:\*+|(?:[•●]\s*){2,}|\bx{2,}|\bx(?=\d)|(?:terminad[oa]s?|finalizad[oa]s?)\s+en\s+(?:el\s+)?|terminacion\s*:?\s*|ultimos\s+(?:4|cuatro)\s+(?:digitos|numeros|cifras)\s*:?\s*)[\s-]*(\d{4})(?!\d)/g;

/** Cada tarjeta o cuenta enmascarada que nombra el aviso, con la palabra que la precede («tarjeta», «cuenta», «visa»…), en el orden en que salen. */
const maskedDigits = (flat: string): { word: string; digits: string }[] => [...flat.matchAll(CARD_RE)].map((m) => ({ word: m[1]!, digits: m[2]! }));

/**
 * Un pago de la tarjeta de crédito («pago de la tarjeta», «pago de tu Tarjeta de Crédito», «pago TC»), sobre el texto ya en minúsculas y sin
 * tildes. «Pago con tarjeta» o «pago de servicios con cargo a tarjeta» son compras, y un aviso de compra que en el pie recuerde «el pago de tu
 * tarjeta» tampoco lo es: si habla de una compra o de un comercio, no es un pago (equivocarse hacia este lado es lo menos grave).
 */
const isCardPayment = (flat: string): boolean =>
  /\bpago\b(?:\s+(?:automatico|programado|total|minimo|facturado|nacional|internacional|realizado|exitoso|efectuado))*\s+(?:de\s+|a\s+)?(?:(?:la|tu|su|mi|una|esta)\s+)?(?:tarjeta|tc)\b/.test(flat) &&
  !/\bcompra\b|compraste|\bcomercio\b/.test(flat);

/**
 * Los 4 últimos dígitos de las tarjetas y cuentas que nombra un aviso, sobre su texto ya en minúsculas y sin tildes. Solo vale lo que va
 * pegado a «tarjeta» o «cuenta» (o Visa, Mastercard, Amex, CMR, TC) y viene enmascarado o con «terminada en»: un año, un folio o un número de
 * operación no cuentan. En el aviso de un pago de la tarjeta solo valen los de la cuenta de donde sale.
 */
function cardsOf(flat: string): string[] {
  const payment = isCardPayment(flat);
  const found: string[] = [];
  for (const { word, digits } of maskedDigits(flat)) {
    if (payment && word !== 'cuenta') continue;
    if (!found.includes(digits)) found.push(digits);
  }
  return found;
}

/** Lo mismo, desde el aviso tal como llegó (correo o notificación). */
export const cardsIn = (raw: string): string[] => cardsOf(plain(emailText(raw)));

/** Lo que se pueda sacar de un aviso del banco; null si no trae un monto. */
export function parseBankMail(raw: string): ParsedMail | null {
  const text = emailText(raw);
  const flat = plain(text);
  const money = (s: string) => Number(s.replace(/[.\s]/g, '').split(',')[0]);
  // «Monto: $12.990» manda sobre cualquier otro peso del correo (saldos, publicidad).
  const named = text.match(/(?:monto|valor|total)(?: de la [a-zá-ú]+)?\s*:?\s*\$\s?([\d.]+(?:,\d+)?)/i);
  const any = [...text.matchAll(/(saldo[^\n$]{0,40})?\$\s?(\d[\d.]*(?:,\d+)?)/gi)].find((m) => !m[1]);
  const amount = money(named?.[1] ?? any?.[2] ?? '');
  if (!amount) return null;
  const income = /has recibido|recibiste|te (ha )?transfiri|te (ha )?deposit|abono|deposito en tu|devolucion|reversa/.test(flat);
  const who =
    text.match(/(?:comercio|destinatario|beneficiario|nombre del destinatario|remitente|ordenante|enviado por)\s*:?\s*\n?\s*([^\n:$]{2,50})/i)?.[1] ??
    text.match(/\b(?:en|a|de) ([A-ZÁÉÍÓÚÑ0-9][A-ZÁÉÍÓÚÑ0-9 .&*_-]{2,40}?)(?=\s+(?:el|por|con|a las)\b|\s*[,.\n]|$)/)?.[1] ??
    '';
  const date = flat.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)(?:\D{0,10}(\d{1,2}):(\d\d))?/);
  const at = date ? new Date(Number(date[3]), Number(date[2]) - 1, Number(date[1]), Number(date[4] ?? 12), Number(date[5] ?? 0)).getTime() : null;
  return {
    kind: income ? 'ingreso' : 'gasto',
    amount,
    who: who.replace(/\s+/g, ' ').trim(),
    account: BANKS.find(([, re]) => re.test(flat))?.[0] ?? '',
    at,
    cards: cardsOf(flat),
    creditCard: /tarjeta\s+de\s+credito|\btc\b/.test(flat) && !isCardPayment(flat),
  };
}

/** Lo que cuenta el aviso de que se pagó la tarjeta de crédito. */
export interface CardPayment {
  amount: number;
  /** Vacío si no se reconoce el banco. */
  account: string;
  /** Los 4 últimos dígitos de la tarjeta que se pagó; vacío si el aviso no los trae (una notificación recortada). */
  card: string;
  /** Los 4 últimos dígitos de la cuenta de donde salió la plata (enmascarada o con su número completo); vacío si no los trae. */
  from: string;
  /** El día que dice el aviso (a mediodía, sin hora), o null. Sirve para lo que se pega o se importa a mano; lo que llega solo usa la hora de llegada. */
  at: number | null;
}

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** El día de un aviso: «25/12/2026» o «viernes 25 de diciembre de 2026» (a mediodía), sobre su texto ya en minúsculas y sin tildes. */
function noticeDay(flat: string): number | null {
  const numeric = flat.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)\b/);
  if (numeric) return new Date(Number(numeric[3]), Number(numeric[2]) - 1, Number(numeric[1]), 12).getTime();
  const long = flat.match(/\b(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|se[pt]iembre|octubre|noviembre|diciembre) de (20\d\d)\b/);
  if (!long) return null;
  const month = MONTH_NAMES.indexOf(long[2] === 'setiembre' ? 'septiembre' : long[2]!);
  return new Date(Number(long[3]), month, Number(long[1]), 12).getTime();
}

/**
 * El pago de la tarjeta de crédito que cuenta un aviso (correo o notificación del banco), o null si no habla de uno o no trae el monto. El monto es
 * el de «Monto»: lo «Utilizado», el saldo o el cupo son de la tarjeta, no del pago. La fecha es la de llegada: el aviso trae la del día, sin hora.
 */
export function parsePayment(raw: string): CardPayment | null {
  const text = emailText(raw);
  const flat = plain(text);
  if (!isCardPayment(flat)) return null;
  const named = text.match(/\bmonto(?:\s+(?:del\s+pago|pagado|a\s+pagar))?\s*:?\s*\$\s?(\d[\d.]*(?:,\d+)?)/i);
  const other = [...text.matchAll(/([\s\S]{0,40})\$\s?(\d[\d.]*(?:,\d+)?)/g)].find((m) => !/utilizad|saldo|cupo|disponible|deuda|minimo|mínimo|facturad/i.test(m[1]!));
  const amount = Number((named?.[1] ?? other?.[2] ?? '').replace(/\./g, '').split(',')[0]);
  if (!amount) return null;
  const masked = maskedDigits(flat);
  // La cuenta de origen puede venir con su número entero («N° de cuenta 00-111-22222-33»): valen sus 4 últimos dígitos.
  const whole = flat.match(/\bcuenta\b[^\d\n*]{0,30}?(\d+(?:(?:-\s*|\.)\d+)*)/)?.[1]?.replace(/\D/g, '') ?? '';
  return {
    amount,
    account: BANKS.find(([, re]) => re.test(flat))?.[0] ?? '',
    card: masked.find((m) => m.word !== 'cuenta')?.digits ?? '',
    from: masked.find((m) => m.word === 'cuenta')?.digits ?? (whole.length >= 6 ? whole.slice(-4) : ''),
    at: noticeDay(flat),
  };
}

/** ¿Habla de algo que pasó con tu plata, y no de una promoción? Para lo que entra solo. */
export const isMovementNotice = (raw: string): boolean => {
  const flat = plain(emailText(raw));
  return /se ha realizado|has recibido|recibiste|realizaste|compra por|compraste|transferencia|cargo|abono|giro|pago (de|por|realizado)/.test(flat) && !/gana |ganate|sorteo|concursa|participa por/.test(flat);
};

/** El mismo movimiento llegado dos veces (notificación y correo). */
export const isRepeat = (list: Movement[], m: Pick<Movement, 'amount' | 'kind' | 'who' | 'at'>): boolean => !!findRepeat(list, m);

/** El movimiento ya anotado del que este aviso es una repetición, si lo hay. */
export function findRepeat(list: Movement[], m: Pick<Movement, 'amount' | 'kind' | 'who' | 'at'>): Movement | undefined {
  return list.find((x) => {
    if (x.amount !== m.amount || x.kind !== m.kind) return false;
    const gap = Math.abs(x.at - m.at);
    const [a, b] = [plain(x.who), plain(m.who)];
    // Un aviso recortado puede traer el comercio a medias o no traerlo, y su hora es la de llegada.
    if (!a || !b) return gap < 30 * 60_000;
    return (a.startsWith(b) || b.startsWith(a)) && gap < 5 * 60_000;
  });
}

export const pesos = (n: number): string => `${n < 0 ? '−' : ''}$${String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

export const movements = (records: MoneyRecord[]): Movement[] => records.filter((r): r is Movement => r.type === 'mov').sort((a, b) => b.at - a.at);
export const budgets = (records: MoneyRecord[]): Budget[] => records.filter((r): r is Budget => r.type === 'presupuesto');

export interface Summary {
  spent: number;
  income: number;
  /** De mayor a menor. */
  byCategory: [string, number][];
}

export function summarize(records: MoneyRecord[], month: Date): Summary {
  return summarizeRange(records, new Date(month.getFullYear(), month.getMonth(), 1).getTime(), new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime() - 1);
}

/**
 * Lo mismo para cualquier período (por ejemplo, de tu día de pago al siguiente). Es el mismo cálculo de Resumen (`spendingIn`), así «Gastado»
 * vale lo mismo en todas las pantallas: los cargos de las transferencias cuentan como gasto («Cargos») y para eso hacen falta todos los registros.
 */
export function summarizeRange(records: MoneyRecord[], from: number, to: number): Summary {
  return spendingIn(records, from, to);
}

/** Avisos que salen de las cuentas, sin modelo. */
export function alerts(records: MoneyRecord[], now: Date, startDay = 1): string[] {
  const list = movements(records);
  const cur = payMonth(now, startDay);
  const before = payMonth(new Date(cur.from - 86_400_000), startDay);
  const month = summarizeRange(records, cur.from, cur.to);
  const previous = summarizeRange(records, before.from, before.to);
  const out: string[] = [];
  for (const b of budgets(records)) {
    const spent = month.byCategory.find(([c]) => c === b.category)?.[1] ?? 0;
    if (spent > b.amount) out.push(`🔴 ${b.category}: pasaste el presupuesto por ${pesos(spent - b.amount)}.`);
    else if (spent >= b.amount * 0.8) out.push(`🟠 ${b.category}: llevas ${pesos(spent)} de ${pesos(b.amount)}.`);
  }
  if (month.income && month.spent > month.income) out.push(`🔴 En este período gastaste ${pesos(month.spent - month.income)} más de lo que entró.`);
  for (const [category, spent] of month.byCategory) {
    const was = previous.byCategory.find(([c]) => c === category)?.[1] ?? 0;
    if (was && spent > was * 1.3 && spent - was >= 10000) out.push(`📈 ${category}: ${pesos(spent - was)} más que todo el período anterior.`);
  }
  const seen = new Map<string, number>();
  for (const m of list) {
    if (m.kind !== 'gasto' || !m.who || m.at < cur.from || m.at > cur.to) continue;
    const key = `${plain(m.who)}|${m.amount}|${new Date(m.at).toDateString()}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    if (seen.get(key) === 2) out.push(`👀 Dos cargos iguales el mismo día: ${pesos(m.amount)} en ${m.who}. Revisa que no sea un cobro doble.`);
  }
  const subscriptions = month.byCategory.find(([c]) => c === 'Suscripciones')?.[1] ?? 0;
  if (subscriptions) out.push(`🔁 Suscripciones del período: ${pesos(subscriptions)} (${pesos(subscriptions * 12)} al año).`);
  return out;
}

/** Lo que se le cuenta al modelo local: totales, no los correos. */
export function advicePrompt(records: MoneyRecord[], month: Date | { from: number; to: number }, label: string): string {
  const now = month instanceof Date ? summarize(records, month) : summarizeRange(records, month.from, month.to);
  const lines = now.byCategory.map(([c, n]) => `- ${c}: ${pesos(n)}`).join('\n');
  const limits = budgets(records).map((b) => `- ${b.category}: ${pesos(b.amount)}`).join('\n');
  return (
    `Mis cuentas de ${label} (pesos chilenos). Ingresos: ${pesos(now.income)}. Gastos: ${pesos(now.spent)}.\nGastos por categoría:\n${lines}\n` +
    (limits ? `Presupuestos que me puse:\n${limits}\n` : '') +
    'Como asesor de finanzas personales, dame 3 consejos concretos y breves para el próximo mes, usando solo estas cifras. Responde en español.'
  );
}
