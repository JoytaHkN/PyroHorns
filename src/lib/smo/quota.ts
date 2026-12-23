// SMO-3: QuotaManager — seguimiento unificado de cuotas por proveedor.
// No duplica el sistema Claude (claude-usage.ts, store/claude.ts, quota-wait.ts, quota-resume.ts):
// lo envuelve para ofrecer una interfaz uniforme con los demás proveedores.

import type { ErrorCategory } from './types';

export type QuotaStatus = 'available' | 'limited' | 'exhausted' | 'unknown';

export interface QuotaWindow {
  limit: number | null;
  remaining: number | null;
  resetsAt: number | null;
  confidence: 'known' | 'estimated';
}

export interface ProviderQuota {
  providerId: string;
  status: QuotaStatus;
  requestWindow: QuotaWindow | null;
  tokenWindow: QuotaWindow | null;
  lastUpdated: number;
  lastError: ErrorCategory | null;
  consecutiveErrors: number;
}

const quotas = new Map<string, ProviderQuota>();

function emptyQuota(providerId: string): ProviderQuota {
  return {
    providerId,
    status: 'unknown',
    requestWindow: null,
    tokenWindow: null,
    lastUpdated: 0,
    lastError: null,
    consecutiveErrors: 0,
  };
}

function parseWindow(headers: Record<string, string>, prefix: string): QuotaWindow | null {
  const limit = headers[`${prefix}-limit`] ?? headers[`x-ratelimit-limit-${prefix}s`];
  const remaining = headers[`${prefix}-remaining`] ?? headers[`x-ratelimit-remaining-${prefix}s`];
  const reset = headers[`${prefix}-reset`] ?? headers[`x-ratelimit-reset-${prefix}s`];
  if (!limit && !remaining) return null;
  const resetsAt = reset ? parseResetTime(reset) : null;
  return {
    limit: limit ? Number(limit) : null,
    remaining: remaining ? Number(remaining) : null,
    resetsAt,
    confidence: 'known',
  };
}

function parseResetTime(value: string): number | null {
  const n = Number(value);
  if (!isNaN(n) && n > 1e9) return n * 1000;
  if (!isNaN(n)) return Date.now() + n * 1000;
  const d = Date.parse(value);
  return isNaN(d) ? null : d;
}

export function classifyHttpError(status: number, body?: string): ErrorCategory {
  if (status === 429) {
    if (body && /quota|exhausted|exceeded/i.test(body)) return 'quota_exhausted';
    if (body && /insufficient.*funds|balance|payment/i.test(body)) return 'insufficient_funds';
    return 'rate_limit';
  }
  if (status === 401 || status === 403) return 'auth_error';
  if (status === 402) return 'insufficient_funds';
  if (status >= 500) return 'server_error';
  if (status === 408) return 'timeout';
  return 'unknown';
}

function statusFromQuota(q: ProviderQuota): QuotaStatus {
  const req = q.requestWindow;
  const tok = q.tokenWindow;
  if (q.lastError === 'quota_exhausted') return 'exhausted';
  if (q.lastError === 'insufficient_funds') return 'exhausted';
  if (req && req.remaining !== null && req.remaining <= 0) {
    if (req.resetsAt && req.resetsAt > Date.now()) return 'exhausted';
    return 'limited';
  }
  if (tok && tok.remaining !== null && tok.remaining <= 0) return 'limited';
  if (req?.remaining !== null || tok?.remaining !== null) return 'available';
  if (q.consecutiveErrors >= 3) return 'limited';
  return 'unknown';
}

export const quotaManager = {
  get(providerId: string): ProviderQuota {
    return quotas.get(providerId) ?? emptyQuota(providerId);
  },

  updateFromHeaders(providerId: string, headers: Record<string, string>): void {
    const existing = quotas.get(providerId) ?? emptyQuota(providerId);
    const requestWindow = parseWindow(headers, 'request') ?? parseWindow(headers, 'x-ratelimit-limit-request') ?? existing.requestWindow;
    const tokenWindow = parseWindow(headers, 'token') ?? existing.tokenWindow;
    const updated: ProviderQuota = {
      ...existing,
      requestWindow,
      tokenWindow,
      lastUpdated: Date.now(),
      lastError: null,
      consecutiveErrors: 0,
    };
    updated.status = statusFromQuota(updated);
    quotas.set(providerId, updated);
  },

  recordSuccess(providerId: string): void {
    const existing = quotas.get(providerId) ?? emptyQuota(providerId);
    const updated = { ...existing, lastUpdated: Date.now(), lastError: null, consecutiveErrors: 0 };
    updated.status = statusFromQuota(updated);
    quotas.set(providerId, updated);
  },

  recordError(providerId: string, status: number, body?: string): void {
    const existing = quotas.get(providerId) ?? emptyQuota(providerId);
    const category = classifyHttpError(status, body);
    const updated: ProviderQuota = {
      ...existing,
      lastUpdated: Date.now(),
      lastError: category,
      consecutiveErrors: existing.consecutiveErrors + 1,
    };
    updated.status = statusFromQuota(updated);
    quotas.set(providerId, updated);
  },

  isAvailable(providerId: string): boolean {
    const q = this.get(providerId);
    return q.status === 'available' || q.status === 'unknown';
  },

  /** Tiempo estimado hasta que se restablezca la cuota, en ms. Null si no se sabe. */
  timeToReset(providerId: string): number | null {
    const q = this.get(providerId);
    const req = q.requestWindow;
    if (req?.resetsAt && req.resetsAt > Date.now()) return req.resetsAt - Date.now();
    const tok = q.tokenWindow;
    if (tok?.resetsAt && tok.resetsAt > Date.now()) return tok.resetsAt - Date.now();
    return null;
  },

  /** Registra información de cuota de Claude directamente (ya viene del sistema existente). */
  recordClaudeQuota(limits: { remaining?: number; resetsAt?: number | null } | null): void {
    if (!limits) return;
    const existing = quotas.get('anthropic') ?? emptyQuota('anthropic');
    const requestWindow: QuotaWindow = {
      limit: null,
      remaining: limits.remaining ?? null,
      resetsAt: limits.resetsAt ?? null,
      confidence: 'known',
    };
    const updated: ProviderQuota = { ...existing, requestWindow, lastUpdated: Date.now(), lastError: null, consecutiveErrors: 0 };
    updated.status = statusFromQuota(updated);
    quotas.set('anthropic', updated);
  },

  all(): ProviderQuota[] {
    return [...quotas.values()];
  },

  clear(providerId: string): void {
    quotas.delete(providerId);
  },
};
