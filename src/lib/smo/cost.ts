// SMO-3: CostEstimator — estimación de costos por operación.

import type { CatalogModel, CostTier } from './types';
import { modelCatalog } from './catalog';

export type CostConfidence = 'known' | 'estimated' | 'unknown';

export interface CostEstimate {
  inputCostUsd: number | null;
  outputCostUsd: number | null;
  totalCostUsd: number | null;
  confidence: CostConfidence;
  source: string | null;
  tier: CostTier;
}

export interface UsageReport {
  providerId: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  reportedCostUsd: number | null;
  timestamp: number;
}

/** Tabla de precios curada (D-SMO-2). Se carga de un JSON en assets cuando exista;
 *  por ahora se mantiene vacía — los precios se añaden conforme se verifiquen. */
interface PriceEntry {
  providerId: string;
  modelPattern: string;
  inputPerMillion: number;
  outputPerMillion: number;
  source: string;
  verifiedDate: string;
}

let priceTable: PriceEntry[] = [];

export function loadPriceTable(entries: PriceEntry[]): void {
  priceTable = entries;
}

function findPrice(providerId: string, apiModel: string): PriceEntry | null {
  return priceTable.find((e) =>
    e.providerId === providerId && (e.modelPattern === apiModel || e.modelPattern === '*'),
  ) ?? null;
}

export const costEstimator = {
  estimate(modelId: string, inputTokens: number, outputTokens: number): CostEstimate {
    const model = modelCatalog.get(modelId);
    if (!model) {
      return { inputCostUsd: null, outputCostUsd: null, totalCostUsd: null, confidence: 'unknown', source: null, tier: 'unknown' };
    }

    if (model.cost.tier === 'free_confirmed') {
      return { inputCostUsd: 0, outputCostUsd: 0, totalCostUsd: 0, confidence: 'known', source: 'free_confirmed tier', tier: 'free_confirmed' };
    }

    if (model.local) {
      return { inputCostUsd: 0, outputCostUsd: 0, totalCostUsd: 0, confidence: 'known', source: 'local model', tier: 'free_confirmed' };
    }

    // Precios del catálogo SMO-1
    if (model.cost.perMillionTokens) {
      const { input, output } = model.cost.perMillionTokens;
      const inputCost = (inputTokens / 1_000_000) * input;
      const outputCost = (outputTokens / 1_000_000) * output;
      return {
        inputCostUsd: inputCost,
        outputCostUsd: outputCost,
        totalCostUsd: inputCost + outputCost,
        confidence: model.cost.verified ? 'known' : 'estimated',
        source: model.cost.verified?.source ?? 'catalog perMillionTokens',
        tier: model.cost.tier,
      };
    }

    // Tabla curada D-SMO-2
    const price = findPrice(model.provider, model.apiModel);
    if (price) {
      const inputCost = (inputTokens / 1_000_000) * price.inputPerMillion;
      const outputCost = (outputTokens / 1_000_000) * price.outputPerMillion;
      return {
        inputCostUsd: inputCost,
        outputCostUsd: outputCost,
        totalCostUsd: inputCost + outputCost,
        confidence: 'known',
        source: `${price.source} (${price.verifiedDate})`,
        tier: model.cost.tier,
      };
    }

    if (model.cost.tier === 'free_limited') {
      return { inputCostUsd: 0, outputCostUsd: 0, totalCostUsd: 0, confidence: 'estimated', source: 'free_limited tier — puede tener condiciones', tier: 'free_limited' };
    }

    return { inputCostUsd: null, outputCostUsd: null, totalCostUsd: null, confidence: 'unknown', source: null, tier: model.cost.tier };
  },

  estimateFromModel(model: CatalogModel, inputTokens: number, outputTokens: number): CostEstimate {
    return this.estimate(model.id, inputTokens, outputTokens);
  },

  isFree(modelId: string): boolean {
    const est = this.estimate(modelId, 0, 0);
    return est.tier === 'free_confirmed' || (est.tier === 'free_limited' && est.confidence !== 'unknown');
  },
};
