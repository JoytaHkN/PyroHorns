// SMO-1: ModelCatalog — catálogo unificado de modelos con capacidades y costo.

import { LOCAL_MODELS, CLOUD_MODELS, AGENT_MODELS, canChat } from '../../data/models';
import { CLOUD_COMPANIES } from '../../data/cloud-catalog';
import { MY_PC } from '../../data/my-pc';
import type { CatalogModel, ModelCapabilities, ModelCostInfo, CostTier } from './types';
import type { LocalModel } from '../../data/models';
import { providerRegistry } from './registry';
import { credentialVault } from './credentials';
import { modeloGratis } from './niveles';

function localCapabilities(m: LocalModel): ModelCapabilities {
  return {
    chat: canChat(m),
    thinking: m.thinking ?? false,
    tools: m.tools ?? false,
    vision: m.kind === 'vision',
    imagegen: m.kind === 'imagegen',
    streaming: true,
    maxContext: m.deepCtx ?? m.defaultCtx ?? null,
  };
}

function localCost(_m: LocalModel): ModelCostInfo {
  return {
    tier: 'free_confirmed',
    perMillionTokens: null,
    conditions: 'Modelo local — sin costo de API.',
    verified: null,
  };
}

/** Tabla provisional de clasificación económica verificada (precursora de D-SMO-6).
 *  Solo entradas con evidencia documentada. keyless por sí solo no implica gratuidad. */
const VERIFIED_COST: Record<string, { tier: CostTier; source: string }> = {
  pollinations: { tier: 'free_limited', source: 'Servicio sin clave, con límite de tasa (1 req/45 s por IP). Documentado en su campo free del catálogo.' },
  mipc: { tier: 'free_confirmed', source: 'Hardware propio del usuario (Mi PC). Sin servicio externo ni cobro.' },
};

function cloudCost(providerId: string, freeText: string, apiModel: string): ModelCostInfo {
  // Los «:free» de OpenRouter y los «-free» de OpenCode Zen no cobran (con límite de uso diario): niveles 2 y 3 del orquestador.
  const verified = VERIFIED_COST[providerId] ?? (modeloGratis(providerId, apiModel) ? { tier: 'free_limited' as const, source: 'Modelo marcado como gratis por el proveedor (con límite de uso).' } : undefined);
  return {
    tier: verified?.tier ?? 'unknown',
    perMillionTokens: null,
    conditions: freeText || null,
    verified: verified ? { source: verified.source, date: '2026-12-23' } : null,
  };
}

function localToCatalog(m: LocalModel): CatalogModel {
  const provider = m.cloud?.provider ?? 'local';
  return {
    id: m.id,
    name: m.name,
    provider,
    apiModel: m.id,
    capabilities: localCapabilities(m),
    cost: localCost(m),
    local: {
      bytes: m.bytes ?? 0,
      quant: m.quant ?? '',
      kvKBPerToken: m.kvKBPerToken ?? 0,
      defaultCtx: m.defaultCtx ?? 0,
      deepCtx: m.deepCtx ?? 0,
    },
  };
}

function cloudToCatalog(cm: (typeof CLOUD_MODELS)[number]): CatalogModel {
  const providerId = cm.cloud?.provider ?? '';
  const company = [...CLOUD_COMPANIES, MY_PC].find((c) => c.id === providerId);
  const freeText = company?.free ?? '';

  return {
    id: cm.id,
    name: cm.name,
    provider: providerId,
    apiModel: cm.cloud?.apiModel ?? cm.id,
    capabilities: {
      chat: true,
      thinking: false,
      tools: false,
      vision: false,
      imagegen: false,
      streaming: true,
      // Pollinations sin clave (Classic API) admite 16 000 caracteres (~4 000 tokens).
      maxContext: providerId === 'pollinations' ? 4000 : null,
    },
    cost: cloudCost(providerId, freeText, cm.cloud?.apiModel ?? cm.id),
  };
}

function allModels(): CatalogModel[] {
  // Claude Code del chat general va con la suscripción del usuario: solo si él lo elige, nunca como reserva automática del SMO.
  const local = [...LOCAL_MODELS, ...AGENT_MODELS.filter((m) => m.localAgent?.runtime !== 'claude')].map(localToCatalog);
  const cloud = CLOUD_MODELS.map(cloudToCatalog);
  return [...local, ...cloud];
}

export const modelCatalog = {
  all(): CatalogModel[] {
    return allModels();
  },

  get(id: string): CatalogModel | undefined {
    return allModels().find((m) => m.id === id);
  },

  forProvider(providerId: string): CatalogModel[] {
    return allModels().filter((m) => m.provider === providerId);
  },

  withCapability(cap: keyof ModelCapabilities): CatalogModel[] {
    return allModels().filter((m) => m.capabilities[cap]);
  },

  async available(): Promise<CatalogModel[]> {
    const providers = providerRegistry.available();
    const providerIds = new Set(providers.map((p) => p.id));
    const all = allModels().filter((m) => providerIds.has(m.provider));

    const results: CatalogModel[] = [];
    for (const m of all) {
      const prov = providerRegistry.get(m.provider);
      if (!prov) continue;
      if (prov.keyless) {
        results.push(m);
      } else {
        const hasKey = await credentialVault.has(m.provider);
        if (hasKey) results.push(m);
      }
    }
    return results;
  },
};
