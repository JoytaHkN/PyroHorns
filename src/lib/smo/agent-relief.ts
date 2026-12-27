// SMO — Relevo entre agentes del Taller (P104): cuando Claude Code termina un turno porque agotó su cupo del plan o su crédito,
// otro agente sigue con el pedido en un turno nuevo. No es un cambio a mitad de turno (imposible con agentes de terminal): la
// sesión de Claude no se mueve; se le pasa al relevo el pedido y lo que alcanzó a hacer. Puro: quién está listo lo dice `probe`.

import type { WorkshopAgent } from '../../store/agent';
import type { AgentItem } from '../agent-chat';
import { FUNDS_LIMIT_TEXT, PLAN_LIMIT_TEXT, RESUME_MESSAGE, resetFromText, type QuotaStop } from '../claude-usage';
import type { ErrorCategory } from './types';

/* ---------- Configuración ---------- */

/** Agentes que pueden relevar a Claude Code (el Agente local del teléfono queda fuera: es para tareas cortas). */
export const RELIEF_AGENTS: WorkshopAgent[] = ['codex', 'opencode', 'cloud', 'agy', 'dsh'];

export interface AgentReliefConfig {
  enabled: boolean;
  /** En orden de preferencia: se usa el primero que esté listo. */
  order: WorkshopAgent[];
}

export const AGENT_RELIEF_DEFAULTS: AgentReliefConfig = { enabled: true, order: ['codex', 'opencode', 'cloud'] };

/** Solo agentes que pueden relevar, sin repetir y en el orden dado. */
export function reliefOrder(order: readonly unknown[]): WorkshopAgent[] {
  const out: WorkshopAgent[] = [];
  for (const a of order) if (RELIEF_AGENTS.includes(a as WorkshopAgent) && !out.includes(a as WorkshopAgent)) out.push(a as WorkshopAgent);
  return out;
}

export function migrateAgentRelief(raw: unknown): AgentReliefConfig {
  if (!raw || typeof raw !== 'object') return { ...AGENT_RELIEF_DEFAULTS, order: [...AGENT_RELIEF_DEFAULTS.order] };
  const r = raw as Record<string, unknown>;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : AGENT_RELIEF_DEFAULTS.enabled,
    order: Array.isArray(r.order) ? reliefOrder(r.order) : [...AGENT_RELIEF_DEFAULTS.order],
  };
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

/** ¿Este mensaje de error es un límite de cupo, de crédito o de peticiones? Lo demás (red, permisos, detenido) no. */
export function limitFromText(text: string, now: number): LimitHit | null {
  if (!text) return null;
  if (FUNDS_LIMIT_TEXT.test(text)) return { kind: 'funds', category: 'insufficient_funds', resetsAt: null, weekly: false };
  const kind: LimitKind | null = PLAN_LIMIT_TEXT.test(text) ? 'plan' : RATE_LIMIT_TEXT.test(text) ? 'rate' : null;
  if (!kind) return null;
  const reset = resetFromText(text, now);
  return { kind, category: kind === 'plan' ? 'quota_exhausted' : 'rate_limit', resetsAt: reset?.resetsAt ?? null, weekly: reset?.weekly ?? /week/i.test(text) };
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
export function handoffMessage(input: { request: string; limited: readonly string[]; work: TurnWork; project?: string }): string {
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
    `${HANDOFF_PREFIX} ${who} ${input.limited.length > 1 ? 'llegaron' : 'llegó'} a su límite de uso; sigues tú con este pedido en el mismo proyecto.`,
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

/** Por qué no pudo seguir cada agente de la lista: «Codex (sin sesión iniciada), OpenCode (no está instalado)». */
const skippedText = (skipped: readonly { name: string; why: string }[]): string => skipped.map((x) => `${x.name} (${x.why})`).join(', ');

/**
 * Nadie puede seguir con el pedido: lo que se escribe en el chat. «Claude Code llegó a su límite semanal. Se reinicia hoy a las 20:20
 * (en 2 h 14 min). Ningún otro agente puede seguir ahora: Codex (sin sesión iniciada), OpenCode (no está instalado).» Si antes se probó
 * a algún relevo (`back` es el agente al que se vuelve), el que chocó con el límite fue ese relevo.
 */
export function noReliefNote(opts: { from: string; hit: Pick<LimitHit, 'kind' | 'weekly'>; when: string; skipped: readonly { name: string; why: string }[]; again: boolean; back?: string }): string {
  const when = opts.when ? ` ${opts.when}.` : '';
  const others = opts.skipped.length ? ` Ningún otro agente puede seguir ahora: ${skippedText(opts.skipped)}.` : ' No hay otro agente disponible para seguir con el pedido.';
  const back = opts.back ? ` Vuelvo a ${opts.back}.` : '';
  return `${opts.from}${opts.again ? ' también' : ''} ${limitWhat(opts.hit)}.${when}${others}${back}`;
}

/** El aviso del celular para lo mismo: título corto y el detalle en el cuerpo (la ruta la pone quien lo manda). */
export function noReliefAlert(opts: { from: string; hit: Pick<LimitHit, 'kind' | 'weekly'>; when: string; skipped: readonly { name: string; why: string }[] }): { title: string; text: string } {
  const when = opts.when ? ` ${opts.when}.` : '';
  const why = opts.skipped.length ? ` ${skippedText(opts.skipped)}.` : '';
  return { title: `${opts.from} ${limitWhat(opts.hit)}`, text: `Ningún otro agente pudo seguir con el pedido.${why}${when}` };
}
