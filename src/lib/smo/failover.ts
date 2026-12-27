// SMO-4: FailoverManager — conmutación automática entre proveedores ante fallos.
// Failover gratuito→gratuito: automático (D-SMO-4). A pagado: requiere autorización vigente.

import type { CatalogModel, CostTier, ErrorCategory } from './types';
import { modelCatalog } from './catalog';
import { availabilityMonitor } from './availability';
import { quotaManager } from './quota';
import { capabilityResolver, type TaskRequirements } from './resolver';
import { useSmoConfig } from '../../store/smo-config';

export interface FailoverAttempt {
  fromProvider: string;
  fromModel: string;
  toProvider: string;
  toModel: string;
  reason: ErrorCategory | 'unavailable';
  timestamp: number;
  automatic: boolean;
}

export interface FailoverResult {
  found: boolean;
  alternative: CatalogModel | null;
  reason: string;
  requiresAuth: boolean;
  attempt: FailoverAttempt | null;
}

const COOLDOWN_MS = 30_000;
const STABILITY_MS = 120_000;

const recentFailovers = new Map<string, { timestamp: number; count: number }>();
const attemptHistory: FailoverAttempt[] = [];
const MAX_HISTORY = 50;
const listeners: ((attempt: FailoverAttempt) => void)[] = [];

function isFree(tier: CostTier): boolean {
  return tier === 'free_confirmed' || tier === 'free_limited';
}

function cooldownKey(from: string, to: string): string {
  return `${from}->${to}`;
}

function isInCooldown(from: string, to: string): boolean {
  const entry = recentFailovers.get(cooldownKey(from, to));
  if (!entry) return false;
  return Date.now() - entry.timestamp < COOLDOWN_MS * Math.min(entry.count, 5);
}

function recordFailover(from: string, to: string): void {
  const key = cooldownKey(from, to);
  const existing = recentFailovers.get(key);
  recentFailovers.set(key, {
    timestamp: Date.now(),
    count: (existing?.count ?? 0) + 1,
  });
}

export interface FailoverOptions {
  /** Proveedores que no se deben elegir en este salto (p. ej. los ya probados o Pollinations en el Taller). */
  excludeProviders?: string[];
  /** Solo proveedores de nube (excluye modelos del teléfono y «Mi PC»). */
  cloudOnly?: boolean;
  /** Exigir herramientas en el candidato. */
  needsTools?: boolean;
  /** Contexto estimado en tokens para descartar modelos demasiado pequeños. */
  estimatedContext?: number;
  /** Si el resolver no encuentra candidato compatible, no caer a `filtered[0]`. */
  strict?: boolean;
}

function findAlternative(
  currentProvider: string,
  currentModel: string,
  freeOnly: boolean,
  opts?: FailoverOptions,
): CatalogModel | null {
  const disabled = new Set(useSmoConfig.getState().disabledProviders);
  const excluded = new Set(opts?.excludeProviders ?? []);
  const allModels = modelCatalog.all().filter((m) =>
    m.provider !== currentProvider &&
    !disabled.has(m.provider) &&
    !excluded.has(m.provider) &&
    (!opts?.cloudOnly || (!m.local && m.provider !== 'mipc')) &&
    availabilityMonitor.isAvailable(m.provider) &&
    quotaManager.isAvailable(m.provider) &&
    !isInCooldown(currentProvider, m.provider),
  );

  const filtered = freeOnly
    ? allModels.filter((m) => isFree(m.cost.tier))
    : allModels;

  if (filtered.length === 0) return null;

  const current = modelCatalog.get(currentModel);
  const requirements: TaskRequirements = {
    category: 'general',
    needsTools: opts?.needsTools ?? current?.capabilities.tools ?? false,
    needsThinking: current?.capabilities.thinking ?? false,
    needsVision: current?.capabilities.vision ?? false,
    estimatedContext: opts?.estimatedContext ?? 0,
    costPreference: freeOnly ? 'free_only' : 'balanced',
  };

  const resolved = capabilityResolver.resolve(requirements, filtered);
  if (resolved.length > 0) return resolved[0]!.model;
  return opts?.strict || opts?.cloudOnly || opts?.needsTools || (opts?.estimatedContext ?? 0) > 0 ? null : filtered[0] ?? null;
}

export const failoverManager = {
  attempt(
    currentProvider: string,
    currentModel: string,
    errorCategory: ErrorCategory | 'unavailable',
    opts?: FailoverOptions,
  ): FailoverResult {
    const current = modelCatalog.get(currentModel);
    const currentIsFree = current ? isFree(current.cost.tier) : false;

    // 1. Buscar alternativa gratuita
    const freeAlt = findAlternative(currentProvider, currentModel, true, opts);
    if (freeAlt) {
      const attempt: FailoverAttempt = {
        fromProvider: currentProvider,
        fromModel: currentModel,
        toProvider: freeAlt.provider,
        toModel: freeAlt.id,
        reason: errorCategory,
        timestamp: Date.now(),
        automatic: true,
      };
      recordFailover(currentProvider, freeAlt.provider);
      attemptHistory.push(attempt);
      if (attemptHistory.length > MAX_HISTORY) attemptHistory.shift();
      for (const cb of listeners) cb(attempt);
      return { found: true, alternative: freeAlt, reason: `Failover automático a ${freeAlt.name} (gratuito).`, requiresAuth: false, attempt };
    }

    // 2. Buscar alternativa pagada (requiere autorización)
    if (!currentIsFree) {
      const paidAlt = findAlternative(currentProvider, currentModel, false, opts);
      if (paidAlt) {
        const attempt: FailoverAttempt = {
          fromProvider: currentProvider,
          fromModel: currentModel,
          toProvider: paidAlt.provider,
          toModel: paidAlt.id,
          reason: errorCategory,
          timestamp: Date.now(),
          automatic: false,
        };
        return { found: true, alternative: paidAlt, reason: `Alternativa disponible: ${paidAlt.name} (requiere autorización).`, requiresAuth: !isFree(paidAlt.cost.tier), attempt };
      }
    }

    return { found: false, alternative: null, reason: 'No hay proveedores alternativos disponibles.', requiresAuth: false, attempt: null };
  },

  isStable(providerId: string): boolean {
    const avail = availabilityMonitor.get(providerId);
    if (!avail.lastSuccess) return false;
    return Date.now() - avail.lastSuccess >= STABILITY_MS && avail.consecutiveFailures === 0;
  },

  recentAttempts(): FailoverAttempt[] {
    return [...attemptHistory];
  },

  onFailover(cb: (attempt: FailoverAttempt) => void): () => void {
    listeners.push(cb);
    return () => {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },

  clearCooldowns(): void {
    recentFailovers.clear();
  },
};
