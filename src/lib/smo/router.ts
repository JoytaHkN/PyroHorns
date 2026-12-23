// SMO-2: SmartRouter — selección inteligente de modelo y proveedor.

import type { CatalogModel, CostTier } from './types';
import { modelCatalog } from './catalog';
import { capabilityResolver, type TaskCategory, type TaskRequirements } from './resolver';
import { useSmoConfig, type SelectionStrategy } from '../../store/smo-config';
import { classifyClaudeTask } from '../claude-router';
import type { WorkshopAgent } from '../../store/agent';

export interface RouteRequest {
  text: string;
  context: 'chat' | 'workshop';
  agent: WorkshopAgent;
  preferences: {
    fixedProvider?: string;
    fixedModel?: string;
    strategy?: SelectionStrategy;
  };
}

export interface RouteDecision {
  model: CatalogModel;
  reason: string;
  paid: boolean;
  manual: boolean;
  requiresConfirmation: boolean;
  fallback: CatalogModel | null;
}

function inferCategory(text: string): TaskCategory {
  const tier = classifyClaudeTask(text);
  if (tier === 'opus') return 'heavy';
  if (tier === 'haiku') return 'research';
  return 'general';
}

function inferRequirements(text: string, agent: WorkshopAgent): TaskRequirements {
  const category = inferCategory(text);
  return {
    category,
    needsTools: agent === 'cloud' || agent === 'local',
    needsThinking: category === 'heavy',
    needsVision: false,
    estimatedContext: 0,
    costPreference: 'free_only',
  };
}

function isPaidOrUnknown(tier: CostTier): boolean {
  return tier === 'paid' || tier === 'unknown';
}

function isCliAgent(agent: WorkshopAgent): boolean {
  return agent === 'claude' || agent === 'codex' || agent === 'opencode' || agent === 'agy' || agent === 'dsh';
}

async function routeLocalFirst(req: RouteRequest): Promise<RouteDecision | null> {
  const requirements = inferRequirements(req.text, req.agent);
  const config = useSmoConfig.getState();
  const disabled = new Set(config.disabledProviders);

  const allModels = modelCatalog.all().filter((m) => !disabled.has(m.provider));

  // 1. Modelos locales disponibles
  const localModels = capabilityResolver.resolve(
    { ...requirements, costPreference: 'free_only' },
    allModels.filter((m) => m.local),
  );
  if (localModels.length > 0) {
    const top = localModels[0]!;
    return {
      model: top.model,
      reason: `Modelo local: ${top.reasons.join(', ')}`,
      paid: false,
      manual: false,
      requiresConfirmation: false,
      fallback: localModels[1]?.model ?? null,
    };
  }

  // 2. Proveedores gratuitos confirmados
  const freeConfirmed = capabilityResolver.resolve(
    { ...requirements, costPreference: 'free_only' },
    allModels.filter((m) => m.cost.tier === 'free_confirmed'),
  );
  if (freeConfirmed.length > 0) {
    const top = freeConfirmed[0]!;
    return {
      model: top.model,
      reason: `Gratuito confirmado: ${top.reasons.join(', ')}`,
      paid: false,
      manual: false,
      requiresConfirmation: false,
      fallback: freeConfirmed[1]?.model ?? null,
    };
  }

  // 3. Proveedores gratuitos condicionados
  const freeLimited = capabilityResolver.resolve(
    { ...requirements, costPreference: 'free_only' },
    allModels.filter((m) => m.cost.tier === 'free_limited'),
  );
  if (freeLimited.length > 0) {
    const top = freeLimited[0]!;
    return {
      model: top.model,
      reason: `Gratuito condicionado: ${top.reasons.join(', ')}`,
      paid: false,
      manual: false,
      requiresConfirmation: false,
      fallback: freeLimited[1]?.model ?? null,
    };
  }

  // 4. Proveedores pagados/desconocidos — requiere confirmación (CostGuard en SMO-3)
  const paidOrUnknown = capabilityResolver.resolve(
    { ...requirements, costPreference: 'balanced' },
    allModels.filter((m) => isPaidOrUnknown(m.cost.tier)),
  );
  if (paidOrUnknown.length > 0) {
    const top = paidOrUnknown[0]!;
    return {
      model: top.model,
      reason: `Proveedor de pago o costo desconocido — requiere autorización`,
      paid: true,
      manual: false,
      requiresConfirmation: true,
      fallback: paidOrUnknown[1]?.model ?? null,
    };
  }

  return null;
}

async function routeCapabilityFirst(req: RouteRequest): Promise<RouteDecision | null> {
  const requirements = inferRequirements(req.text, req.agent);
  const config = useSmoConfig.getState();
  const disabled = new Set(config.disabledProviders);
  const allModels = modelCatalog.all().filter((m) => !disabled.has(m.provider));

  const resolved = capabilityResolver.resolve({ ...requirements, costPreference: 'balanced' }, allModels);
  if (resolved.length === 0) return null;

  const best = resolved[0]!;
  const paid = isPaidOrUnknown(best.model.cost.tier);
  return {
    model: best.model,
    reason: `Mejor capacidad: ${best.reasons.join(', ')}`,
    paid,
    manual: false,
    requiresConfirmation: paid,
    fallback: resolved[1]?.model ?? null,
  };
}

async function routeManual(req: RouteRequest): Promise<RouteDecision | null> {
  const { fixedProvider, fixedModel } = req.preferences;
  if (!fixedProvider && !fixedModel) return null;

  const disabled = new Set(useSmoConfig.getState().disabledProviders);
  const all = modelCatalog.all();
  let match: CatalogModel | undefined;

  if (fixedModel) {
    match = all.find((m) => m.id === fixedModel && !disabled.has(m.provider));
    if (!match && fixedProvider) {
      match = all.find((m) => m.provider === fixedProvider && m.apiModel === fixedModel && !disabled.has(m.provider));
    }
  } else if (fixedProvider) {
    if (disabled.has(fixedProvider)) return null;
    match = all.find((m) => m.provider === fixedProvider);
  }

  if (!match) return null;

  const paid = isPaidOrUnknown(match.cost.tier);
  return {
    model: match,
    reason: 'Selección manual del usuario',
    paid,
    manual: true,
    requiresConfirmation: paid,
    fallback: null,
  };
}

export const smartRouter = {
  async route(req: RouteRequest): Promise<RouteDecision | null> {
    if (isCliAgent(req.agent)) return null;

    const strategy = req.preferences.strategy ?? useSmoConfig.getState().strategy;

    // Selección explícita: fixedProvider/fixedModel tienen prioridad absoluta.
    // Si falla, no se sustituye silenciosamente por otro proveedor.
    if (req.preferences.fixedProvider || req.preferences.fixedModel) {
      return routeManual(req);
    }

    if (strategy === 'manual') return null;

    if (strategy === 'capability_first') return routeCapabilityFirst(req);
    return routeLocalFirst(req);
  },

  /** Sugerencia síncrona que respeta la misma lógica que route():
   *  estrategia, preferredProvider, disabledProviders y filtro de capacidades.
   *  No ejecuta comprobaciones async (claves, disponibilidad).
   *  Devuelve null si no puede sugerir (CLI, manual sin match, o sin candidatos). */
  suggest(text: string, agent: WorkshopAgent): { providerId: string; apiModel: string; paid: boolean } | null {
    if (isCliAgent(agent)) return null;
    const config = useSmoConfig.getState();
    const strategy = config.strategy;
    const disabled = new Set(config.disabledProviders);
    const allModels = modelCatalog.all().filter((m) => !disabled.has(m.provider));
    const requirements = inferRequirements(text, agent);

    // Estrategia manual: solo el proveedor preferido del usuario.
    if (strategy === 'manual') {
      if (!config.preferredProvider) return null;
      const match = allModels.find((m) => m.provider === config.preferredProvider);
      if (!match) return null;
      return { providerId: match.provider, apiModel: match.apiModel, paid: isPaidOrUnknown(match.cost.tier) };
    }

    // Si hay proveedor preferido, priorizarlo (pero no forzar si strategy no es manual).
    if (config.preferredProvider) {
      const preferred = allModels.filter((m) => m.provider === config.preferredProvider);
      const resolved = capabilityResolver.resolve({ ...requirements, costPreference: 'free_only' }, preferred);
      if (resolved.length > 0) {
        const best = resolved[0]!.model;
        return { providerId: best.provider, apiModel: best.apiModel, paid: isPaidOrUnknown(best.cost.tier) };
      }
    }

    let candidates: CatalogModel[];
    if (strategy === 'capability_first') {
      const resolved = capabilityResolver.resolve({ ...requirements, costPreference: 'balanced' }, allModels);
      candidates = resolved.map((r) => r.model);
    } else {
      // local_first: solo gratuitos (confirmados o condicionados) y locales
      const free = capabilityResolver.resolve(
        { ...requirements, costPreference: 'free_only' },
        allModels.filter((m) => m.local || m.cost.tier === 'free_confirmed' || m.cost.tier === 'free_limited'),
      );
      candidates = free.map((r) => r.model);
    }

    if (candidates.length === 0) return null;
    const best = candidates[0]!;
    return {
      providerId: best.provider,
      apiModel: best.apiModel,
      paid: isPaidOrUnknown(best.cost.tier),
    };
  },
};
