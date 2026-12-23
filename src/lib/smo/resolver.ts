// SMO-2: CapabilityResolver — resolución de capacidades por tarea.

import type { CatalogModel } from './types';
import { modelCatalog } from './catalog';

export type TaskCategory = 'heavy' | 'code' | 'research' | 'vision' | 'general';

export type CostPreference = 'free_only' | 'cheapest' | 'balanced' | 'best';

export interface TaskRequirements {
  category: TaskCategory;
  needsTools: boolean;
  needsThinking: boolean;
  needsVision: boolean;
  estimatedContext: number;
  costPreference: CostPreference;
}

export interface ResolveResult {
  model: CatalogModel;
  score: number;
  reasons: string[];
}

function meetsRequirements(m: CatalogModel, req: TaskRequirements): string | null {
  if (req.needsVision && !m.capabilities.vision) return 'sin visión';
  if (req.needsTools && !m.capabilities.tools) return 'sin herramientas';
  if (!m.capabilities.chat) return 'no conversa';
  if (req.estimatedContext > 0 && m.capabilities.maxContext !== null && req.estimatedContext > m.capabilities.maxContext) return 'contexto insuficiente';
  if (req.costPreference === 'free_only' && m.cost.tier !== 'free_confirmed' && m.cost.tier !== 'free_limited') return 'no gratuito';
  return null;
}

function score(m: CatalogModel, req: TaskRequirements): number {
  let s = 0;
  if (req.needsThinking && m.capabilities.thinking) s += 20;
  if (req.needsTools && m.capabilities.tools) s += 20;
  if (req.needsVision && m.capabilities.vision) s += 20;
  if (m.capabilities.streaming) s += 5;

  if (m.cost.tier === 'free_confirmed') s += 15;
  else if (m.cost.tier === 'free_limited') s += 10;
  else if (m.cost.tier === 'unknown') s += 0;
  else if (m.cost.tier === 'paid') s -= 5;

  if (m.local) s += 10;

  if (m.capabilities.maxContext !== null) {
    if (req.estimatedContext > 0 && m.capabilities.maxContext >= req.estimatedContext * 2) s += 5;
  }

  if (req.category === 'heavy' && m.capabilities.thinking) s += 10;
  if (req.category === 'code' && m.capabilities.tools) s += 10;
  if (req.category === 'vision' && m.capabilities.vision) s += 10;

  return s;
}

export const capabilityResolver = {
  resolve(req: TaskRequirements, models?: CatalogModel[]): ResolveResult[] {
    const all = models ?? modelCatalog.all();
    const results: ResolveResult[] = [];
    for (const m of all) {
      const rejection = meetsRequirements(m, req);
      if (rejection) continue;
      const reasons: string[] = [];
      if (m.local) reasons.push('modelo local');
      if (m.capabilities.thinking && req.needsThinking) reasons.push('razonamiento');
      if (m.capabilities.tools && req.needsTools) reasons.push('herramientas');
      if (m.cost.tier === 'free_confirmed') reasons.push('gratuito confirmado');
      else if (m.cost.tier === 'free_limited') reasons.push('gratuito condicionado');
      results.push({ model: m, score: score(m, req), reasons });
    }
    results.sort((a, b) => b.score - a.score);
    return results;
  },
};
