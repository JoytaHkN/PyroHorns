// SMO-6/SMO-7: HealthCheck — informe de estado del sistema y nivel de degradación (§11).

import { availabilityMonitor, type ProviderAvailability } from './availability';
import { quotaManager, type ProviderQuota } from './quota';
import { providerRegistry } from './registry';
import type { ProviderEntry } from './types';
import { costGuard } from './cost-guard';

export type HealthLevel = 0 | 1 | 2 | 3 | 4;

export type ProviderStatus = 'ok' | 'degraded' | 'down' | 'unknown';

export interface ProviderHealth {
  id: string;
  name: string;
  status: ProviderStatus;
  quota: ProviderQuota | null;
  availability: ProviderAvailability;
}

export interface HealthReport {
  level: HealthLevel;
  providers: ProviderHealth[];
  localServersRunning: number;
  mcpConfigured: boolean;
  debianAvailable: boolean;
  networkReachable: boolean;
  authorization: { globalEnabled: boolean; globalRevoked: boolean; dailyBudgetUsd: number; spentTodayUsd: number } | null;
  timestamp: number;
}

function providerStatus(avail: ProviderAvailability): ProviderStatus {
  if (avail.status === 'available') return 'ok';
  if (avail.status === 'degraded') return 'degraded';
  if (avail.status === 'unavailable') return 'down';
  return 'unknown';
}

const levelListeners: ((from: HealthLevel, to: HealthLevel, reason: string) => void)[] = [];
let lastLevel: HealthLevel = 0;

function isFreeProvider(p: ProviderEntry): boolean {
  return p.keyless;
}

export const healthCheck = {
  report(opts?: { localServersRunning?: number; debianAvailable?: boolean; networkReachable?: boolean; mcpConfigured?: boolean }): HealthReport {
    const allProviders = providerRegistry.all();
    const providers: ProviderHealth[] = allProviders.map((p) => {
      const avail = availabilityMonitor.get(p.id);
      return {
        id: p.id,
        name: p.name,
        status: providerStatus(avail),
        quota: quotaManager.get(p.id),
        availability: avail,
      };
    });

    const networkReachable = opts?.networkReachable ?? true;
    const debianAvailable = opts?.debianAvailable ?? false;
    const localServersRunning = opts?.localServersRunning ?? 0;

    const level = this.computeLevel(providers, networkReachable, localServersRunning > 0, debianAvailable);

    const ga = costGuard.getGlobalAuth();
    const authorization = {
      globalEnabled: ga.enabled,
      globalRevoked: ga.revoked,
      dailyBudgetUsd: ga.dailyBudgetUsd,
      spentTodayUsd: ga.spentTodayUsd,
    };

    return {
      level,
      providers,
      localServersRunning,
      mcpConfigured: opts?.mcpConfigured ?? false,
      debianAvailable,
      networkReachable,
      authorization,
      timestamp: Date.now(),
    };
  },

  computeLevel(
    providers: ProviderHealth[],
    networkReachable: boolean,
    hasLocalModel: boolean,
    debianAvailable: boolean,
  ): HealthLevel {
    if (!networkReachable && !hasLocalModel && !debianAvailable) return 4;
    if (!networkReachable) return 3;

    const remoteUp = providers.filter((p) => p.status === 'ok' || p.status === 'unknown');
    const freeUp = remoteUp.filter((p) => {
      const reg = providerRegistry.get(p.id);
      return reg && isFreeProvider(reg);
    });
    const paidUp = remoteUp.filter((p) => {
      const reg = providerRegistry.get(p.id);
      return reg && !isFreeProvider(reg);
    });

    if (remoteUp.length === 0) return hasLocalModel || debianAvailable ? 3 : 4;
    if (paidUp.length === 0 && freeUp.length > 0) return 2;

    const anyDown = providers.some((p) => p.status === 'down');
    if (anyDown) return 1;

    return 0;
  },

  currentLevel(): HealthLevel {
    return lastLevel;
  },

  updateLevel(newLevel: HealthLevel, reason: string): void {
    if (newLevel !== lastLevel) {
      const prev = lastLevel;
      lastLevel = newLevel;
      for (const cb of levelListeners) cb(prev, newLevel, reason);
    }
  },

  onLevelChange(cb: (from: HealthLevel, to: HealthLevel, reason: string) => void): () => void {
    levelListeners.push(cb);
    return () => {
      const idx = levelListeners.indexOf(cb);
      if (idx >= 0) levelListeners.splice(idx, 1);
    };
  },
};
