// SMO-4: FreeTierRecoveryManager — retorno automático a proveedores gratuitos cuando se recuperan.
// El retorno solo ocurre en un punto seguro (entre turnos), nunca interrumpiendo una operación en curso.

import { availabilityMonitor } from './availability';
import { quotaManager } from './quota';
import { modelCatalog } from './catalog';
import type { CostTier } from './types';

export interface RecoveryCandidate {
  providerId: string;
  modelId: string;
  modelName: string;
  tier: CostTier;
  stableSince: number;
}

export interface RecoveryEvent {
  candidate: RecoveryCandidate;
  previousProvider: string;
  previousModel: string;
  timestamp: number;
}

const STABILITY_WINDOW_MS = 60_000;

const listeners: ((event: RecoveryEvent) => void)[] = [];

function isFree(tier: CostTier): boolean {
  return tier === 'free_confirmed' || tier === 'free_limited';
}

export const freeTierRecovery = {
  checkRecoverable(currentProvider: string, currentModel: string): RecoveryCandidate | null {
    const current = modelCatalog.get(currentModel);
    if (current && isFree(current.cost.tier)) return null;

    const freeModels = modelCatalog.all().filter((m) =>
      m.provider !== currentProvider &&
      isFree(m.cost.tier) &&
      availabilityMonitor.isAvailable(m.provider) &&
      quotaManager.isAvailable(m.provider),
    );

    for (const m of freeModels) {
      const avail = availabilityMonitor.get(m.provider);
      if (
        avail.lastSuccess &&
        avail.consecutiveFailures === 0 &&
        Date.now() - avail.lastSuccess <= STABILITY_WINDOW_MS * 3 &&
        avail.lastSuccess > (avail.lastFailure ?? 0) + STABILITY_WINDOW_MS
      ) {
        return {
          providerId: m.provider,
          modelId: m.id,
          modelName: m.name,
          tier: m.cost.tier,
          stableSince: avail.lastSuccess,
        };
      }
    }

    return null;
  },

  applyRecovery(
    candidate: RecoveryCandidate,
    previousProvider: string,
    previousModel: string,
  ): RecoveryEvent {
    const event: RecoveryEvent = {
      candidate,
      previousProvider,
      previousModel,
      timestamp: Date.now(),
    };
    for (const cb of listeners) cb(event);
    return event;
  },

  onRecovery(cb: (event: RecoveryEvent) => void): () => void {
    listeners.push(cb);
    return () => {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },
};
