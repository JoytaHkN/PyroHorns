// SMO — Relevo entre agentes del Taller (P104): cuando un agente (Claude Code, Antigravity, Codex, OpenCode, DeepSeek Harness o
// la Nube) termina un turno porque agotó su cupo, su crédito o su límite de peticiones, otro agente sigue con el pedido en un
// turno nuevo. No es un cambio a mitad de turno (imposible con agentes de terminal): la sesión del primero no se mueve; se le
// pasa al relevo el pedido y lo que alcanzó a hacer. Con los que publican su uso (Claude Code y Codex) el cambio puede ser
// antes: al pasar del umbral, el siguiente mensaje ya va al relevo. Puro: quién está listo lo dice `probe`.

import type { WorkshopAgent } from '../../store/agent';
import type { AgentItem } from '../agent-chat';
import { FUNDS_LIMIT_TEXT, PLAN_LIMIT_TEXT, RESUME_MESSAGE, resetFromText, type QuotaStop } from '../claude-usage';
import type { ErrorCategory } from './types';

/* ---------- Configuración ---------- */

/** Agentes que pueden relevar a otro (el Agente local del teléfono queda fuera: es para tareas cortas). */
export const RELIEF_AGENTS: WorkshopAgent[] = ['codex', 'opencode', 'cloud', 'agy', 'dsh'];
/** Agentes cuyo límite dispara el relevo: los que relevan y Claude Code. */
export const RELIEF_ORIGINS: WorkshopAgent[] = ['claude', ...RELIEF_AGENTS];

export interface AgentReliefConfig {
  enabled: boolean;
  /** En orden de preferencia: se usa el primero que esté listo. */
  order: WorkshopAgent[];
  /** Cambiar antes de agotarse: con los que publican su uso, al pasar de `earlyAt` el siguiente mensaje ya va al relevo. */
  early: boolean;
  /** Porcentaje del cupo usado (de su ventana más llena) a partir del cual se cambia. */
  earlyAt: number;
  /**
   * Spec 002, corrección D: antes de pasar a otro agente, seguir con la otra cuenta del mismo (Cuenta 1 ↔ Cuenta 2) si tiene sesión y
   * cupo. Mismo agente y mismo historial; solo si las dos están agotadas se pasa al siguiente de `order`.
   */
  cuentas: boolean;
}

/** Los umbrales que se ofrecen en las opciones. */
export const EARLY_STEPS = [80, 90, 95, 98] as const;
const EARLY_DEFAULT = 95;

/**
 * Las suscripciones primero (Codex y Antigravity entran solos y son los más capaces), luego lo gratis (OpenCode) y al final la
 * Nube, que puede cobrar y pasa por CostGuard.
 */
export const AGENT_RELIEF_DEFAULTS: AgentReliefConfig = { enabled: true, order: ['codex', 'agy', 'opencode', 'cloud'], early: true, earlyAt: EARLY_DEFAULT, cuentas: true };
/** El orden por defecto antes de que Antigravity pudiera relevar (versión 3 de la configuración). */
export const LEGACY_RELIEF_ORDER: readonly WorkshopAgent[] = ['codex', 'opencode', 'cloud'];

/** Solo agentes que pueden relevar, sin repetir y en el orden dado. */
export function reliefOrder(order: readonly unknown[]): WorkshopAgent[] {
  const out: WorkshopAgent[] = [];
  for (const a of order) if (RELIEF_AGENTS.includes(a as WorkshopAgent) && !out.includes(a as WorkshopAgent)) out.push(a as WorkshopAgent);
  return out;
}

const earlyAtOf = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(99, Math.max(50, v))) : EARLY_DEFAULT);

export function migrateAgentRelief(raw: unknown): AgentReliefConfig {
  if (!raw || typeof raw !== 'object') return { ...AGENT_RELIEF_DEFAULTS, order: [...AGENT_RELIEF_DEFAULTS.order] };
  const r = raw as Record<string, unknown>;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : AGENT_RELIEF_DEFAULTS.enabled,
    order: Array.isArray(r.order) ? reliefOrder(r.order) : [...AGENT_RELIEF_DEFAULTS.order],
    early: typeof r.early === 'boolean' ? r.early : AGENT_RELIEF_DEFAULTS.early,
    earlyAt: earlyAtOf(r.earlyAt),
    cuentas: typeof r.cuentas === 'boolean' ? r.cuentas : AGENT_RELIEF_DEFAULTS.cuentas,
  };
}

/**
 * De la versión 3 a la 4: quien seguía con el orden por defecto de entonces (no lo tocó) recibe el nuevo, con Antigravity; a quien
 * lo cambió se le respeta tal cual (puede sumarlo con un toque). Solo al migrar: al editar, quitar Antigravity debe quedar quitado.
 */
export function upgradeReliefOrder(cfg: AgentReliefConfig): AgentReliefConfig {
  return cfg.order.join() === LEGACY_RELIEF_ORDER.join() ? { ...cfg, order: [...AGENT_RELIEF_DEFAULTS.order] } : cfg;
}

/* ---------- Detección del límite ---------- */

/** «plan»: cupo de 5 h o semanal; «funds»: sin crédito o tope de gasto; «rate»: límite de peticiones de un proveedor gratis. */
export type LimitKind = 'plan' | 'funds' | 'rate';

export interface LimitHit {
  kind: LimitKind;
  category: Extract<ErrorCategory, 'quota_exhausted' | 'insufficient_funds' | 'rate_limit'>;
  /** Segundos desde 1970; null si el aviso no lo dice. */
  resetsAt: number | null;
  weekly: boolean;
}

const RATE_LIMIT_TEXT = /rate[ _-]?limit(?:ed| exceeded| reached)?|too many requests|\b429\b|quota (?:exceeded|exhausted)|resource[_ ]exhausted/i;
/**
 * El cupo de la suscripción de otros agentes. Antigravity (2026-12-27): «Individual quota reached. Please upgrade your subscription
 * to increase your limits. Resets in 166h56m21s.», con `RESOURCE_EXHAUSTED (code 429)` en su error.
 */
const AGENT_PLAN_TEXT = /individual quota reached|upgrade your subscription to increase your limits/i;

/** ¿Este mensaje de error es un límite de cupo, de crédito o de peticiones? Lo demás (red, permisos, detenido) no. */
export function limitFromText(text: string, now: number): LimitHit | null {
  if (!text) return null;
  if (FUNDS_LIMIT_TEXT.test(text)) return { kind: 'funds', category: 'insufficient_funds', resetsAt: null, weekly: false };
  const kind: LimitKind | null = PLAN_LIMIT_TEXT.test(text) || AGENT_PLAN_TEXT.test(text) ? 'plan' : RATE_LIMIT_TEXT.test(text) ? 'rate' : null;
  if (!kind) return null;
  const reset = resetFromText(text, now);
  return { kind, category: kind === 'plan' ? 'quota_exhausted' : 'rate_limit', resetsAt: reset?.resetsAt ?? null, weekly: reset?.weekly ?? /week/i.test(text) };
}

/** Un aviso de Codex que no terminó el turno (lo vuelve a intentar solo). */
const RETRYING = /\(reintentando\)\s*$/;

/**
 * ¿Con qué límite terminó el turno? Solo cuentan los avisos (errores) que quedaron tras el último texto del agente: uno anterior
 * del que se recuperó no cuenta, ni un «(reintentando)». Lo que el agente escribe como respuesta nunca se mira (puede hablar de
 * «429» o «rate limit» sin haber chocado con nada). Cupo o crédito ganan a un límite de peticiones si hay varios.
 */
export function turnLimit(items: readonly AgentItem[], now: number): LimitHit | null {
  const after = items.slice(items.map((x) => x.kind).lastIndexOf('user') + 1);
  const tail = after.slice(after.map((x) => x.kind).lastIndexOf('text') + 1);
  const hits = tail.flatMap((x) => (x.kind === 'note' && !RETRYING.test(x.text) ? [limitFromText(x.text, now)] : [])).filter((h): h is LimitHit => !!h);
  return hits.find((h) => h.kind !== 'rate') ?? hits[0] ?? null;
}

/* ---------- Antes de agotarse ---------- */

/** Una ventana de uso que publica el propio agente: Claude Code (5 h y semanal) o Codex (primaria y secundaria). */
export interface UsageWindow {
  /** 0..100. */
  percent: number;
  /** Segundos desde 1970; null si no lo informa (entonces no se usa: podría ser una cifra vieja). */
  resetsAt: number | null;
  weekly: boolean;
  /** Lo que dura la ventana, en minutos, si el agente lo dice (Codex: 300 = 5 horas, 10 080 = semana). */
  mins?: number | null;
}

/**
 * ¿Alguna ventana pasó del umbral? La que tarde más en volver (la que de verdad manda). Solo ventanas con hora de reinicio aún
 * por llegar: sin ella no se sabe si la cifra es de la ventana actual.
 */
export function nearLimit(windows: readonly (UsageWindow | null | undefined)[], threshold: number, now: number): (LimitHit & { percent: number }) | null {
  let best: UsageWindow | null = null;
  for (const w of windows) {
    if (!w || w.resetsAt === null || w.resetsAt * 1000 <= now || w.percent < threshold) continue;
    if (!best || w.resetsAt > best.resetsAt!) best = w;
  }
  return best ? { kind: 'plan', category: 'quota_exhausted', resetsAt: best.resetsAt, weekly: best.weekly, percent: Math.round(best.percent) } : null;
}

/** Lo último que Codex dijo de su cupo (`account/rateLimits/updated`, protocolo v2 de `app-server`, 0.175). */
export interface CodexUsage {
  primary: UsageWindow | null;
  secondary: UsageWindow | null;
  at: number;
}

const codexWindow = (raw: unknown): UsageWindow | null => {
  const w = raw && typeof raw === 'object' ? (raw as { usedPercent?: unknown; windowDurationMins?: unknown; resetsAt?: unknown }) : null;
  if (!w || typeof w.usedPercent !== 'number' || !Number.isFinite(w.usedPercent)) return null;
  const mins = typeof w.windowDurationMins === 'number' ? w.windowDurationMins : null;
  return { percent: Math.min(100, Math.max(0, w.usedPercent)), resetsAt: typeof w.resetsAt === 'number' ? w.resetsAt : null, weekly: mins !== null && mins >= 7 * 1440 && mins < 8 * 1440, mins };
};

/**
 * Suma un aviso de cupo de Codex a lo que ya se sabía. Los avisos son parciales: lo que llega vacío no borra lo anterior. Solo el
 * cupo general de Codex (`limitId` «codex» o sin él); los de un modelo concreto no deciden el cambio.
 */
export function mergeCodexUsage(old: CodexUsage | null, params: unknown, now: number): CodexUsage | null {
  const snap = (params as { rateLimits?: Record<string, unknown> } | null)?.rateLimits;
  if (!snap || typeof snap !== 'object') return old;
  if (snap.limitId !== undefined && snap.limitId !== null && snap.limitId !== 'codex') return old;
  return {
    primary: codexWindow(snap.primary) ?? old?.primary ?? null,
    secondary: codexWindow(snap.secondary) ?? old?.secondary ?? null,
    at: now,
  };
}

/**
 * La respuesta de `account/rateLimits/read` con la forma del aviso `account/rateLimits/updated`, para sumarla igual: el cupo «codex»
 * de `rateLimitsByLimitId` si viene por separado y, si no, el general. Null si no trae nada.
 */
export function codexReadAsUpdate(result: unknown): { rateLimits: Record<string, unknown> } | null {
  const r = result && typeof result === 'object' ? (result as { rateLimits?: unknown; rateLimitsByLimitId?: unknown }) : null;
  const byId = r?.rateLimitsByLimitId && typeof r.rateLimitsByLimitId === 'object' ? (r.rateLimitsByLimitId as Record<string, unknown>).codex : undefined;
  const snap = byId ?? r?.rateLimits;
  return snap && typeof snap === 'object' ? { rateLimits: snap as Record<string, unknown> } : null;
}

/**
 * Si el aviso dice que el cupo ya se alcanzó (`rateLimitReachedType`), hasta cuándo (ms): la ventana llena que más tarde vuelve
 * o, si ninguna llega al 100 %, la que más tarde vuelve. Null si no lo dice o no trae una hora por llegar.
 */
export function codexReachedUntil(usage: CodexUsage | null, params: unknown, now: number): number | null {
  const snap = (params as { rateLimits?: Record<string, unknown> } | null)?.rateLimits;
  if (!snap || typeof snap.rateLimitReachedType !== 'string' || !usage) return null;
  if (snap.limitId !== undefined && snap.limitId !== null && snap.limitId !== 'codex') return null;
  const live = [usage.primary, usage.secondary].filter((w): w is UsageWindow => !!w && w.resetsAt !== null && w.resetsAt * 1000 > now);
  const full = live.filter((w) => w.percent >= 100);
  const pick = (full.length ? full : live).reduce<number | null>((m, w) => Math.max(m ?? 0, w.resetsAt!), null);
  return pick === null ? null : pick * 1000;
}

/** Por qué un mensaje va directo al relevo sin pasar por el agente elegido. */
export type AheadReason = 'agotado' | 'umbral';

export interface AheadHit {
  hit: LimitHit;
  reason: AheadReason;
  /** Solo con «umbral»: el porcentaje usado. */
  percent?: number;
}

/**
 * Antes de enviar: ¿el agente elegido ya consta sin cupo (`exhaustedUntilMs`, su propio aviso) o, si se pidió cambiar antes,
 * alguna de sus ventanas publicadas pasó del umbral? Lo primero vale aunque el cambio anticipado esté apagado: es un error seguro.
 */
export function aheadOfLimit(input: { exhaustedUntilMs: number | null; windows: readonly (UsageWindow | null | undefined)[]; early: boolean; threshold: number; now: number }): AheadHit | null {
  if (input.exhaustedUntilMs !== null && input.exhaustedUntilMs > input.now) {
    return { hit: { kind: 'plan', category: 'quota_exhausted', resetsAt: Math.floor(input.exhaustedUntilMs / 1000), weekly: false }, reason: 'agotado' };
  }
  if (!input.early) return null;
  const near = nearLimit(input.windows, input.threshold, input.now);
  if (!near) return null;
  const { percent, ...hit } = near;
  return { hit, reason: 'umbral', percent };
}

/** La ventana que publica cada agente, ya como `UsageWindow`, de lo que la app guarda de Claude Code (`useClaude().limits`). */
export function claudeWindows(limits: { fiveHour?: { percent: number; resetsAt: number | null }; week?: { percent: number; resetsAt: number | null } } | null): UsageWindow[] {
  if (!limits) return [];
  return [
    ...(limits.fiveHour ? [{ ...limits.fiveHour, weekly: false }] : []),
    ...(limits.week ? [{ ...limits.week, weekly: true }] : []),
  ];
}

/** Ventana que usa el cambio anticipado de Claude: el cupo activo de 5 horas, no la acumulación semanal. */
export function claudeDailyWindows(limits: { fiveHour?: { percent: number; resetsAt: number | null } } | null): UsageWindow[] {
  return limits?.fiveHour ? [{ ...limits.fiveHour, weekly: false }] : [];
}

/**
 * ¿El turno de Claude Code (`result`) terminó por su cupo del plan o por falta de crédito? Basta el texto (con o sin 429) o un
 * `rate_limit_event` rechazado antes; no hace falta que la ventana anotada esté llena. Un 429 pasajero sin ese texto no cuenta.
 */
export function claudeLimit(result: { is_error?: boolean; api_error_status?: unknown; result?: unknown }, rejected: QuotaStop | null, now: number): LimitHit | null {
  if (!result.is_error) return null;
  const text = typeof result.result === 'string' ? result.result : '';
  const hit = limitFromText(text, now);
  if (hit && hit.kind !== 'rate') return { ...hit, resetsAt: hit.resetsAt ?? rejected?.resetsAt ?? null, weekly: hit.weekly || !!rejected?.weekly };
  if (rejected) return { kind: 'plan', category: 'quota_exhausted', resetsAt: rejected.resetsAt, weekly: rejected.weekly };
  return null;
}

/* ---------- Elección del relevo ---------- */

/** free: gratis; subscription: va en una suscripción ya pagada (Codex con ChatGPT); paid/unknown: cobra por uso o no se sabe. */
export type ReliefCost = 'free' | 'subscription' | 'paid' | 'unknown';

export interface ReliefProbe {
  agent: WorkshopAgent;
  ready: boolean;
  /** Por qué no está listo (para el registro). */
  why?: string;
  cost: ReliefCost;
  /** Su envío pasa por CostGuard (Nube): si es de pago, CostGuard decide con la autorización vigente. */
  guarded?: boolean;
  /** Su propio cupo no está agotado. */
  quotaOk: boolean;
  /** Lo que se pone en `workshop.model` (sin valor: el suyo por defecto). */
  model?: string;
  modelLabel: string;
  /** Solo Nube: el proveedor (`workshop.cloudProvider`). */
  provider?: string;
}

export interface ReliefSkip {
  agent: WorkshopAgent;
  why: string;
  /** De pago sin un mecanismo de autorización que lo cubra: se avisa con `authRequired`. */
  needsAuth: boolean;
  /** El modelo que habría usado. */
  model?: string;
}

export interface ReliefPick {
  choice: ReliefProbe | null;
  skipped: ReliefSkip[];
}

/** Un pedido se pasa como mucho a 3 agentes (Claude → A → B → C); luego, lo de siempre: esperar el cupo. */
export const MAX_RELIEF_HOPS = 3;

export const isAutomatic = (p: Pick<ReliefProbe, 'cost'>): boolean => p.cost === 'free' || p.cost === 'subscription';

/**
 * El primero de la lista que esté listo y con cupo. Lo gratis o de suscripción entra solo; lo de pago, solo si su envío pasa por
 * CostGuard (que exige la autorización vigente). Se pregunta a cada agente en orden y se para en el primero que sirve.
 */
export async function chooseRelief(order: readonly WorkshopAgent[], exclude: readonly WorkshopAgent[], probe: (agent: WorkshopAgent) => Promise<ReliefProbe>): Promise<ReliefPick> {
  const skipped: ReliefSkip[] = [];
  for (const agent of reliefOrder(order)) {
    if (exclude.includes(agent)) continue;
    let p: ReliefProbe;
    try {
      p = await probe(agent);
    } catch (e) {
      skipped.push({ agent, why: e instanceof Error ? e.message : 'no se pudo comprobar', needsAuth: false });
      continue;
    }
    if (!p.ready) skipped.push({ agent, why: p.why ?? 'no está listo', needsAuth: false });
    else if (!p.quotaOk) skipped.push({ agent, why: 'su cupo está agotado', needsAuth: false });
    else if (isAutomatic(p) || p.guarded) return { choice: p, skipped };
    else skipped.push({ agent, why: 'es de pago y no hay autorización que lo cubra', needsAuth: true, model: p.modelLabel });
  }
  return { choice: null, skipped };
}

/* ---------- Relevo entre las dos cuentas del mismo agente (spec 002, corrección D) ---------- */

/**
 * Agentes cuyo cupo es de la cuenta y que pueden seguir con la otra sin perder el hilo: Claude Code y Codex comparten el historial entre
 * cuentas (retoman la misma conversación); Antigravity empieza una conversación nueva con la otra cuenta y recibe el traspaso.
 * OpenCode (modelos gratis; su servidor tendría que reiniciarse) y la Nube no.
 */
export const ACCOUNT_RELIEF_AGENTS: readonly WorkshopAgent[] = ['claude', 'codex', 'agy'];
/** Los que retoman la misma conversación con la otra cuenta (no necesitan el traspaso, solo «continúa»). */
export const SHARED_HISTORY_AGENTS: readonly WorkshopAgent[] = ['claude', 'codex'];

/** ¿Se prueba la otra cuenta de este agente? Solo una vez por pedido y por agente, con la opción activada. */
export function wantsOtherAccount(cfg: Pick<AgentReliefConfig, 'cuentas'>, agent: WorkshopAgent, alreadyTried: readonly WorkshopAgent[]): boolean {
  return cfg.cuentas !== false && ACCOUNT_RELIEF_AGENTS.includes(agent) && !alreadyTried.includes(agent);
}

/** «Cuenta 1 de Claude Code sin cupo: sigo con la Cuenta 2.» (con la hora de vuelta, si se sabe). */
export function accountReliefNote(opts: { agent: string; from: string; to: string; when: string; hit?: Pick<LimitHit, 'kind' | 'weekly'>; ahead?: Pick<AheadHit, 'reason' | 'percent' | 'hit'> }): string {
  const what = opts.ahead?.reason === 'umbral' ? `va en el ${opts.ahead.percent ?? 0} % de su cupo` : opts.hit?.kind === 'funds' ? 'sin crédito' : 'sin cupo';
  const when = opts.when ? ` ${opts.when}.` : '';
  return `${opts.from} de ${opts.agent} ${what}: sigo con la ${opts.to}.${when} Mismo agente; si la ${opts.to} también se agota, sigue el relevo de siempre.`;
}

/**
 * Lo que recibe el mismo agente al seguir con la otra cuenta en la misma conversación (Claude Code y Codex). Empieza por «Relevo:» para
 * que `pendingRequest` no lo tome por el pedido del usuario.
 */
export function accountResumeMessage(opts: { agent: string; from: string; to: string }): string {
  return `${HANDOFF_PREFIX} la ${opts.from} de ${opts.agent} se quedó sin cupo y sigues con la ${opts.to}, en la misma conversación. Continúa con lo que estabas haciendo (revisa antes git status y git diff: puede haber cambios a medias); si no alcanzaste a empezar, atiende el último pedido del usuario.`;
}

/* ---------- Traspaso ---------- */

/** Tope del mensaje de traspaso completo (pedido, lo hecho y las indicaciones). */
export const HANDOFF_MAX = 1500;
export const HANDOFF_PREFIX = 'Relevo:';

const SECRETS: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /\b(Bearer)\s+[A-Za-z0-9._~+/=-]{12,}/gi,
  /\b(api[_-]?key|access[_-]?token|auth[_-]?token|token|password|passwd|contraseña|clave|secret|secreto)(\s*[:=]\s*)["']?[^\s"']{4,}/gi,
];

/** Quita claves, tokens y contraseñas reconocibles: el traspaso se ve en el chat y va a otro proveedor. */
export function redactSecrets(text: string): string {
  let out = text;
  for (const re of SECRETS) out = out.replace(re, (_all, label?: string, sep?: string) => (typeof label === 'string' && typeof sep === 'string' ? `${label}${sep}[oculto]` : typeof label === 'string' && /bearer/i.test(label) ? `${label} [oculto]` : '[oculto]'));
  return out;
}

const clip = (text: string, max: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

/** El pedido del usuario que quedó sin terminar: el último que escribió él (no «continúa» automático ni otro traspaso). */
export function pendingRequest(items: readonly AgentItem[]): string {
  const users = items.filter((x): x is Extract<AgentItem, { kind: 'user' }> => x.kind === 'user');
  for (let i = users.length - 1; i >= 0; i--) {
    const t = users[i]!.text;
    if (t !== RESUME_MESSAGE && !t.startsWith(HANDOFF_PREFIX)) return t;
  }
  return users[users.length - 1]?.text ?? '';
}

export interface TurnWork {
  /** «Edit: src/a.ts», «Bash: npm test (error)»… */
  steps: string[];
  files: string[];
  lastText: string | null;
}

const FILE_TOOLS = /^(?:edit|write|multiedit|notebookedit|patch|str_replace_editor|create_file|write_file|edit_file)$/i;

/** Lo que hizo el agente en el último turno: lo que va después del último mensaje del usuario. */
export function turnWork(items: readonly AgentItem[]): TurnWork {
  const lastUser = items.map((x) => x.kind).lastIndexOf('user');
  const after = items.slice(lastUser + 1);
  const steps: string[] = [];
  const files: string[] = [];
  let lastText: string | null = null;
  for (const x of after) {
    if (x.kind === 'text' && x.text.trim()) lastText = x.text;
    if (x.kind !== 'tool' || x.name === 'permiso') continue;
    const detail = clip(redactSecrets(x.detail.split('\n')[0] ?? ''), 80);
    steps.push(`${x.name}${detail ? `: ${detail}` : ''}${x.status === 'error' ? ' (error)' : x.status === 'denied' ? ' (no permitido)' : x.status === 'running' || x.status === 'ask' ? ' (sin terminar)' : ''}`);
    if (FILE_TOOLS.test(x.name) && detail && !files.includes(detail)) files.push(detail);
  }
  return { steps, files, lastText };
}

const joinNames = (names: readonly string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;

/**
 * El mensaje con que el relevo empieza su turno (se ve en el chat como un mensaje más). Breve, en español, sin secretos y como
 * mucho `HANDOFF_MAX` caracteres: el pedido, lo que alcanzó a hacer el anterior y que compruebe el estado real antes de seguir.
 */
export function handoffMessage(input: { request: string; limited: readonly string[]; work: TurnWork; project?: string; manual?: boolean }): string {
  const who = joinNames(input.limited) || 'El agente anterior';
  const last = input.limited[input.limited.length - 1] ?? 'El agente anterior';
  const request = clip(redactSecrets(input.request), 500) || '(no se encontró el pedido: revisa la conversación)';
  const lines: string[] = [];
  let used = 0;
  for (const step of input.work.steps.slice(-12)) {
    if (used + step.length + 3 > 300) {
      lines.push(`- … y ${input.work.steps.length - lines.length} paso(s) más`);
      break;
    }
    lines.push(`- ${step}`);
    used += step.length + 3;
  }
  const lastText = input.work.lastText ? clip(redactSecrets(input.work.lastText), 220) : '';
  const out = [
    input.manual
      ? `${HANDOFF_PREFIX} ${who} terminó su turno; sigues tú con este pedido en el mismo proyecto (salto manual).`
      : `${HANDOFF_PREFIX} ${who} ${input.limited.length > 1 ? 'llegaron' : 'llegó'} a su límite de uso; sigues tú con este pedido en el mismo proyecto.`,
    // El relevo empieza sin contexto: con la carpeta a la vista no busca el proyecto en otro sitio.
    ...(input.project ? [`Carpeta del proyecto (dentro de Debian): ${input.project}`] : []),
    '',
    'Pedido pendiente del usuario:',
    `«${request}»`,
    '',
    lines.length ? `Lo que alcanzó a hacer ${last}:` : `${last} no alcanzó a usar herramientas.`,
    ...lines,
    ...(lastText ? [`Su último mensaje: «${lastText}»`] : []),
    '',
    'Antes de seguir, revisa el estado real del proyecto (git status y git diff): puede haber cambios a medias. Luego termina el pedido.',
  ].join('\n');
  return out.length > HANDOFF_MAX ? `${out.slice(0, HANDOFF_MAX - 1)}…` : out;
}

/* ---------- Avisos ---------- */

/** Lo que le pasó al agente: «llegó a su límite», «llegó a su límite semanal», «se quedó sin crédito»… */
const limitWhat = (hit: Pick<LimitHit, 'kind' | 'weekly'>): string =>
  hit.kind === 'funds' ? 'se quedó sin crédito' : hit.kind === 'rate' ? 'llegó a su límite de peticiones' : `llegó a su límite${hit.weekly ? ' semanal' : ''}`;

/** «Claude Code llegó a su límite. Se reinicia hoy a las 20:20 (en 2 h 14 min). Sigo con Codex · su modelo por defecto. …» */
export function reliefNote(opts: { from: string; hit: Pick<LimitHit, 'kind' | 'weekly'>; when: string; to: string; model: string; again: boolean }): string {
  const what = limitWhat(opts.hit);
  const when = opts.when ? ` ${opts.when}.` : '';
  const back = opts.again ? '' : ' No vuelve solo: para regresar a Claude Code, elígelo en el selector de agente.';
  return `${opts.from}${opts.again ? ' también' : ''} ${what}.${when} Sigo con ${opts.to} · ${opts.model}.${back}`;
}

/** Aviso del salto pedido con el botón (no hubo límite): se pasan el pedido y lo hecho, igual que en un relevo. */
export function manualReliefNote(opts: { from: string; to: string; model: string }): string {
  return `Salto manual: ${opts.from} termina su turno y sigue ${opts.to} · ${opts.model}, con el pedido pendiente y lo que ya se hizo.`;
}

/** «no tiene cupo» o «va en el 96 % de su cupo». */
const aheadWhat = (ahead: Pick<AheadHit, 'reason' | 'percent' | 'hit'>): string =>
  ahead.reason === 'umbral' ? `va en el ${ahead.percent ?? 0} % de su cupo${ahead.hit.weekly ? ' semanal' : ''}` : 'no tiene cupo';

/**
 * El mensaje va directo al relevo, sin gastar un turno en el agente elegido: «Antigravity no tiene cupo. Se reinicia el lunes a
 * las 10:00 (en 7 días). Tu mensaje va directo a Codex · su modelo por defecto. …» o, antes de agotarse, «Claude Code va en el
 * 96 % de su cupo. … Para no cortarse a la mitad, tu mensaje va a Codex · …».
 */
export function directNote(opts: { from: string; ahead: Pick<AheadHit, 'reason' | 'percent' | 'hit'>; when: string; to: string; model: string }): string {
  const when = opts.when ? ` ${opts.when}.` : '';
  const go = opts.ahead.reason === 'umbral' ? `Para no cortarse a la mitad, tu mensaje va a ${opts.to} · ${opts.model}.` : `Tu mensaje va directo a ${opts.to} · ${opts.model}.`;
  return `${opts.from} ${aheadWhat(opts.ahead)}.${when} ${go} No vuelve solo: para regresar a ${opts.from}, elígelo en el selector de agente.`;
}

/** Nadie más puede seguir: el mensaje va igual al agente elegido (puede que ya tenga cupo), y se dice por qué. */
export function directFallbackNote(opts: { from: string; ahead: Pick<AheadHit, 'reason' | 'percent' | 'hit'>; when: string; skipped: readonly { name: string; why: string }[] }): string {
  const when = opts.when ? ` ${opts.when}.` : '';
  const others = opts.skipped.length ? `ningún otro agente puede seguir ahora: ${skippedText(opts.skipped)}` : 'no hay otro agente disponible';
  return `${opts.from} ${aheadWhat(opts.ahead)}.${when} Como ${others}, lo intento igual con ${opts.from}.`;
}

/**
 * Lo que recibe el relevo cuando el mensaje va directo a él: el pedido completo (es lo que el usuario acaba de escribir, no un
 * resumen), sin claves, con la carpeta y que revise el estado real antes de empezar (el anterior pudo dejar cambios a medias).
 */
export function directMessage(input: { from: string; ahead: Pick<AheadHit, 'reason'>; request: string; project?: string }): string {
  const why = input.ahead.reason === 'umbral' ? `${input.from} está por agotar su cupo` : `${input.from} no tiene cupo ahora`;
  return [
    `${HANDOFF_PREFIX} ${why}; sigues tú en el mismo proyecto.`,
    ...(input.project ? [`Carpeta del proyecto (dentro de Debian): ${input.project}`] : []),
    'Antes de empezar, revisa el estado real del proyecto (git status y git diff): puede haber cambios a medias.',
    '',
    'Pedido del usuario:',
    redactSecrets(input.request).trim() || '(vacío)',
  ].join('\n');
}

/** Por qué no pudo seguir cada agente de la lista: «Codex (sin sesión iniciada), OpenCode (no está instalado)». */
const skippedText = (skipped: readonly { name: string; why: string }[]): string => skipped.map((x) => `${x.name} (${x.why})`).join(', ');

/**
 * Nadie puede seguir con el pedido: lo que se escribe en el chat. «Claude Code llegó a su límite semanal. Se reinicia hoy a las 20:20
 * (en 2 h 14 min). Ningún otro agente puede seguir ahora: Codex (sin sesión iniciada), OpenCode (no está instalado).» Si antes se probó
 * a algún relevo (`back` es el agente al que se vuelve), el que chocó con el límite fue ese relevo.
 */
export function noReliefNote(opts: { from: string; hit: Pick<LimitHit, 'kind' | 'weekly'>; when: string; skipped: readonly { name: string; why: string }[]; again: boolean; back?: string; manual?: boolean }): string {
  const when = opts.when ? ` ${opts.when}.` : '';
  const others = opts.skipped.length ? ` Ningún otro agente puede seguir ahora: ${skippedText(opts.skipped)}.` : ' No hay otro agente disponible para seguir con el pedido.';
  const back = opts.back ? ` Vuelvo a ${opts.back}.` : '';
  const why = opts.manual ? `${opts.from} terminó su turno, pero` : `${opts.from}${opts.again ? ' también' : ''} ${limitWhat(opts.hit)}.`;
  return `${why}${opts.manual ? '' : when}${others}${back}`;
}

/** El aviso del celular para lo mismo: título corto y el detalle en el cuerpo (la ruta la pone quien lo manda). */
export function noReliefAlert(opts: { from: string; hit: Pick<LimitHit, 'kind' | 'weekly'>; when: string; skipped: readonly { name: string; why: string }[] }): { title: string; text: string } {
  const when = opts.when ? ` ${opts.when}.` : '';
  const why = opts.skipped.length ? ` ${skippedText(opts.skipped)}.` : '';
  return { title: `${opts.from} ${limitWhat(opts.hit)}`, text: `Ningún otro agente pudo seguir con el pedido.${why}${when}` };
}
