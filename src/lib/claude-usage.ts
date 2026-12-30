/**
 * Lo que Claude Code informa mientras trabaja: el uso del plan (ventanas de 5 horas y semanal), el gasto de la conversación y
 * los modelos de la cuenta. Formas comprobadas con la CLI 2.1.330 el 2026-12-10. Puro.
 */
export interface LimitWindow {
  /** 0..100. */
  percent: number;
  /** Segundos desde 1970; null si no lo informa. */
  resetsAt: number | null;
}

export interface Limits {
  fiveHour?: LimitWindow;
  week?: LimitWindow;
  at: number;
}

export interface Spent {
  /** Lo que leyó (incluida la memoria reutilizada) y lo que escribió, en tokens. */
  read: number;
  written: number;
  cost: number;
  turns: number;
  /** Total que lleva el proceso abierto: el costo llega acumulado y así se suma solo lo nuevo. */
  processCost: number;
}

export interface ClaudeModelInfo {
  value: string;
  name: string;
  hint: string;
}

export const noSpent: Spent = { read: 0, written: 0, cost: 0, turns: 0, processCost: 0 };

/** Consumo acumulado entre todos los chats y proyectos del Taller. */
export function totalSpent(byPath: Record<string, Spent>): Omit<Spent, 'processCost'> {
  let read = 0;
  let written = 0;
  let cost = 0;
  let turns = 0;
  for (const s of Object.values(byPath)) {
    read += s.read;
    written += s.written;
    cost += s.cost;
    turns += s.turns;
  }
  return { read, written, cost, turns };
}

/**
 * Total persistente desde que PyroHorns empezó a registrar respuestas.
 * No depende de que la conversación siga en `spent`.
 */
export type LifetimeSpent = Omit<Spent, 'processCost'>;

export function addLifetimeSpent(total: LifetimeSpent, before: Spent, after: Spent): LifetimeSpent {
  return {
    read: total.read + after.read - before.read,
    written: total.written + after.written - before.written,
    cost: total.cost + after.cost - before.cost,
    turns: total.turns + after.turns - before.turns,
  };
}

/**
 * Consumo por proyecto desde que se usa en el Taller (pedido del 2026-12-30): no baja al empezar una conversación nueva ni al
 * borrarla. La primera vez se parte de lo que ya tenía la conversación abierta de ese proyecto (lo anterior no se guardaba).
 */
export function addProjectSpent(byProject: Record<string, LifetimeSpent>, path: string, before: Spent, after: Spent): Record<string, LifetimeSpent> {
  const seed: LifetimeSpent = byProject[path] ?? { read: before.read, written: before.written, cost: before.cost, turns: before.turns };
  return { ...byProject, [path]: addLifetimeSpent(seed, before, after) };
}

/** «12 k leídos · 3 k escritos · US$0,42». */
export const spentText = (s: LifetimeSpent | undefined): string =>
  s && s.turns > 0 ? `${thousands(s.read)} leídos · ${thousands(s.written)} escritos · US$${s.cost.toFixed(2).replace('.', ',')}` : 'Aún sin respuestas';

interface Raw {
  utilization?: number;
  resetsAt?: number;
  rateLimitType?: string;
  unifiedWindows?: Record<string, Raw>;
}

const windowOf = (raw: Raw | undefined): LimitWindow | undefined =>
  typeof raw?.utilization === 'number'
    ? { percent: Math.round(Math.min(100, Math.max(0, raw.utilization <= 1 ? raw.utilization * 100 : raw.utilization))), resetsAt: raw.resetsAt ?? null }
    : undefined;

/** Un aviso `rate_limit_event`; lo que no trae conserva lo anterior. */
export function mergeLimits(old: Limits | null, info: unknown, now: number): Limits | null {
  const raw = (info ?? {}) as Raw;
  let fiveHour = windowOf(raw.unifiedWindows?.five_hour);
  let week = windowOf(raw.unifiedWindows?.seven_day);
  if (!fiveHour && !week) {
    const single = windowOf(raw);
    if (/seven|week|7d/i.test(raw.rateLimitType ?? '')) week = single;
    else fiveHour = single;
  }
  if (!fiveHour && !week) return old;
  return { ...old, ...(fiveHour ? { fiveHour } : {}), ...(week ? { week } : {}), at: now };
}

/** Una ventana que ya se reinició vale cero: la cifra vieja asustaría sin motivo. */
export const current = (w: LimitWindow | undefined, now: number): LimitWindow | undefined =>
  w && w.resetsAt !== null && w.resetsAt * 1000 <= now ? { percent: 0, resetsAt: null } : w;

/** El cierre de una respuesta (`result`). */
export function addResult(old: Spent, result: { total_cost_usd?: number; usage?: Record<string, unknown> }): Spent {
  const u = result.usage ?? {};
  const n = (k: string) => (typeof u[k] === 'number' ? (u[k] as number) : 0);
  const total = result.total_cost_usd ?? old.processCost;
  // Si el total baja es que se abrió un proceso nuevo: todo él es nuevo.
  const added = total >= old.processCost ? total - old.processCost : total;
  return {
    read: old.read + n('input_tokens') + n('cache_creation_input_tokens') + n('cache_read_input_tokens'),
    written: old.written + n('output_tokens'),
    cost: old.cost + added,
    turns: old.turns + 1,
    processCost: total,
  };
}

/** La lista de modelos de la respuesta a `initialize`. */
export function modelsFrom(models: unknown): ClaudeModelInfo[] {
  if (!Array.isArray(models)) return [];
  return models.flatMap((m: { value?: string; displayName?: string; description?: string }) =>
    m?.value && /^[\w.[\]-]+$/.test(m.value) && m.value !== 'default' ? [{ value: m.value, name: m.displayName ?? m.value, hint: m.description ?? '' }] : [],
  );
}

export const initializeLine = JSON.stringify({ type: 'control_request', request_id: 'pyro-init', request: { subtype: 'initialize' } });

/** «hoy a las 18:30 (en 2 h 14 min)». */
export function resetText(resetsAt: number | null, now: number): string {
  if (resetsAt === null) return '';
  const when = new Date(resetsAt * 1000);
  const hour = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
  const left = Math.max(0, Math.round((when.getTime() - now) / 60_000));
  const day = when.toDateString() === new Date(now).toDateString() ? 'hoy' : `el ${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][when.getDay()]}`;
  const wait = left < 60 ? `${left} min` : left < 48 * 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${Math.round(left / 1440)} días`;
  return `Se reinicia ${day} a las ${hour} (en ${wait})`;
}

/** Cifras de tokens legibles: «900», «48,2 mil», «1,5 M» y «176 M» (antes un total grande salía como «175984,9 mil»). */
export const thousands = (n: number): string => {
  if (n < 1000) return String(n);
  if (n < 999_950) return `${Math.round(n / 100) / 10}`.replace('.', ',') + ' mil';
  const m = n / 1_000_000;
  return `${m < 10 ? Math.round(m * 10) / 10 : Math.round(m)}`.replace('.', ',') + ' M';
};

/** El cupo del plan se agotó: cuándo vuelve y si es el de la semana. */
export interface QuotaStop {
  /** Segundos desde 1970. */
  resetsAt: number;
  weekly: boolean;
}

/** Lo que anuncia un `rate_limit_event` rechazado. El tope de gasto («overage») no vuelve por esperar. */
export function rejectedBy(info: unknown, now: number): QuotaStop | null {
  const raw = (info ?? {}) as { status?: string; resetsAt?: number; rateLimitType?: string; isUsingOverage?: boolean };
  if (raw.status !== 'rejected' || raw.isUsingOverage || raw.rateLimitType === 'overage' || !raw.resetsAt || raw.resetsAt * 1000 <= now) return null;
  return { resetsAt: raw.resetsAt, weekly: /seven|week/i.test(raw.rateLimitType ?? '') };
}

/** El texto con que Claude Code (y Codex) anuncian que se acabó el cupo del plan. */
export const PLAN_LIMIT_TEXT = /hit your (?:session|weekly|usage|5-hour|daily|opus|sonnet)? ?limit|usage limit reached|(?:5-hour|weekly|session) limit reached/i;
/** Tope de gasto o sin crédito: esperar no lo arregla. */
export const FUNDS_LIMIT_TEXT = /spend limit|usage credits|credit balance|insufficient[_ ](?:funds|balance|credits?|quota)|exceeded your current quota|payment required/i;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Minutos que una zona va por delante de UTC en ese instante («UTC», «+02:00», «America/Santiago»); null si no se conoce. */
export function zoneOffset(zone: string, at: number): number | null {
  const z = zone.trim();
  if (/^(?:utc|gmt|z)$/i.test(z)) return 0;
  const fixed = /^(?:utc|gmt)?\s*([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(z);
  if (fixed) return (fixed[1] === '-' ? -1 : 1) * (Number(fixed[2]) * 60 + Number(fixed[3] ?? 0));
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(at));
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour') % 24, n('minute'));
    const offset = Math.round((asUtc - Math.floor(at / 60_000) * 60_000) / 60_000);
    return Number.isFinite(offset) ? offset : null;
  } catch {
    return null;
  }
}

/**
 * La hora de reinicio que trae el propio mensaje: «resets 8:20pm (UTC)», «resets 6pm», «resets Dec 29, 5pm (Europe/Madrid)»,
 * «resets 20:20» o «try again in 2 days 3 hours». Sin zona, la hora local; si esa hora ya pasó hoy, es la de mañana. Segundos.
 */
export function resetFromText(text: string, now: number): QuotaStop | null {
  const weekly = /week/i.test(text);
  const m = /\bresets?\s+(?:at\s+|on\s+)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m?\.?(?![a-z]))?(?:\s*\(([^)]{1,40})\))?/i.exec(text);
  if (m && (m[5] || m[4])) {
    const half = m[5]?.toLowerCase();
    let hour = Number(m[3]);
    const minute = Number(m[4] ?? 0);
    if (half ? hour < 1 || hour > 12 : hour > 23) return null;
    if (minute > 59) return null;
    if (half) hour = (hour % 12) + (half === 'p' ? 12 : 0);
    const month = m[1] ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
    const day = month >= 0 ? Number(m[2]) : 0;
    const offset = m[6] ? zoneOffset(m[6], now) : null;
    let target: number;
    if (offset !== null) {
      const here = new Date(now + offset * 60_000);
      const at = (y: number, mo: number, d: number) => Date.UTC(y, mo, d, hour, minute) - offset * 60_000;
      target = month >= 0 ? at(here.getUTCFullYear(), month, day) : at(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate());
      if (month >= 0 && target < now - 86_400_000) target = at(here.getUTCFullYear() + 1, month, day);
      else if (month < 0 && target <= now) target = at(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate() + 1);
    } else {
      const here = new Date(now);
      const at = (y: number, mo: number, d: number) => new Date(y, mo, d, hour, minute, 0, 0).getTime();
      target = month >= 0 ? at(here.getFullYear(), month, day) : at(here.getFullYear(), here.getMonth(), here.getDate());
      if (month >= 0 && target < now - 86_400_000) target = at(here.getFullYear() + 1, month, day);
      else if (month < 0 && target <= now) target = at(here.getFullYear(), here.getMonth(), here.getDate() + 1);
    }
    return { resetsAt: Math.floor(target / 1000), weekly };
  }
  return relativeReset(text, now, weekly);
}

/** Un plazo: «2 days 3 hours», «166h56m21s» (Antigravity), «3d4h», «45m». Cada unidad, de la más larga a la más corta. */
const DURATION = /(?:\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|d|h|m|s)(?![a-z])[\s,]*(?:and\s+)?)+/i;
const RELATIVE = new RegExp(String.raw`(?:try again|resets?|retry|available again)\s+in\s+(${DURATION.source})`, 'i');

/** «try again in 2 days 3 hours» (Codex) o «Resets in 166h56m21s» (Antigravity): ahora más el plazo. */
function relativeReset(text: string, now: number, weekly: boolean): QuotaStop | null {
  const rel = RELATIVE.exec(text);
  if (!rel) return null;
  let seconds = 0;
  for (const [, n, unit] of rel[1]!.matchAll(/(\d+)\s*([a-z]+)/gi)) {
    const u = unit!.toLowerCase();
    seconds += Number(n) * (u.startsWith('d') ? 86_400 : u.startsWith('h') ? 3600 : u.startsWith('m') ? 60 : 1);
  }
  return seconds > 0 ? { resetsAt: Math.floor((now + seconds * 1000) / 1000), weekly } : null;
}

/**
 * ¿La respuesta que acaba de cerrar (`result`) falló por el cupo? Con lo anunciado antes (`rejected`) o, si no llegó, con el texto
 * del error: la ventana que esté llena o, si no hay, la hora que trae el propio mensaje. Sin saber cuándo vuelve no se ofrece nada:
 * puede ser una espera de segundos.
 */
export function quotaStop(result: { is_error?: boolean; api_error_status?: unknown; result?: unknown }, rejected: QuotaStop | null, limits: Limits | null, now: number): QuotaStop | null {
  if (!result.is_error) return null;
  const text = typeof result.result === 'string' ? result.result : '';
  if (/spend limit|usage credits|credit balance/i.test(text)) return null;
  if (rejected) return rejected;
  if (result.api_error_status !== 429 && !PLAN_LIMIT_TEXT.test(text)) return null;
  const full = (w: LimitWindow | undefined) => (w && w.percent >= 95 && w.resetsAt !== null && w.resetsAt * 1000 > now ? w.resetsAt : null);
  const week = full(limits?.week);
  const five = full(limits?.fiveHour);
  return week ? { resetsAt: week, weekly: true } : five ? { resetsAt: five, weekly: false } : resetFromText(text, now);
}

/** Lo que se le manda al volver el cupo. */
export const RESUME_MESSAGE = 'Se había agotado el cupo y ya volvió. Continúa con lo que estabas haciendo; si no alcanzaste a empezar, atiende mi último pedido.';
/** Margen tras la hora anunciada, para no llegar un instante antes. */
export const RESUME_MARGIN = 45_000;
export const resumeAt = (stop: QuotaStop): number => stop.resetsAt * 1000 + RESUME_MARGIN;
