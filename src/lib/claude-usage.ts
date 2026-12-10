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

export const thousands = (n: number): string => (n < 1000 ? String(n) : `${Math.round(n / 100) / 10}`.replace('.', ',') + ' mil');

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

/**
 * ¿La respuesta que acaba de cerrar (`result`) falló por el cupo? Con lo anunciado antes (`rejected`) o, si no llegó, con el texto
 * del error y la ventana que esté llena. Sin saber cuándo vuelve no se ofrece nada: puede ser una espera de segundos.
 */
export function quotaStop(result: { is_error?: boolean; api_error_status?: unknown; result?: unknown }, rejected: QuotaStop | null, limits: Limits | null, now: number): QuotaStop | null {
  if (!result.is_error) return null;
  const text = typeof result.result === 'string' ? result.result : '';
  if (/spend limit|usage credits|credit balance/i.test(text)) return null;
  if (rejected) return rejected;
  if (result.api_error_status !== 429 && !/hit your (session|weekly|usage|5-hour)? ?limit|usage limit reached/i.test(text)) return null;
  const full = (w: LimitWindow | undefined) => (w && w.percent >= 95 && w.resetsAt !== null && w.resetsAt * 1000 > now ? w.resetsAt : null);
  const week = full(limits?.week);
  const five = full(limits?.fiveHour);
  return week ? { resetsAt: week, weekly: true } : five ? { resetsAt: five, weekly: false } : null;
}

/** Lo que se le manda al volver el cupo. */
export const RESUME_MESSAGE = 'Se había agotado el cupo y ya volvió. Continúa con lo que estabas haciendo; si no alcanzaste a empezar, atiende mi último pedido.';
/** Margen tras la hora anunciada, para no llegar un instante antes. */
export const RESUME_MARGIN = 45_000;
export const resumeAt = (stop: QuotaStop): number => stop.resetsAt * 1000 + RESUME_MARGIN;
