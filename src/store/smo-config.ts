// SMO-2/SMO-3: ConfigStore — configuración persistente del SMO.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';
import type { AuthMode } from '@/lib/smo/cost-guard';

export type SelectionStrategy = 'local_first' | 'capability_first' | 'manual';

export interface EconomicConfig {
  defaultAuthMode: AuthMode;
  globalAuthEnabled: boolean;
  globalDailyBudgetUsd: number;
  projectBudgets: Record<string, number>; // presupuesto total (no diario) por proyecto
}

export interface SmoConfig {
  strategy: SelectionStrategy;
  preferredProvider: string | null;
  disabledProviders: string[];
  economic: EconomicConfig;
}

interface SmoConfigState extends SmoConfig {
  update: (partial: Partial<SmoConfig>) => void;
  updateEconomic: (partial: Partial<EconomicConfig>) => void;
}

const ECONOMIC_DEFAULTS: EconomicConfig = {
  defaultAuthMode: 'per_operation',
  globalAuthEnabled: false,
  globalDailyBudgetUsd: 0,
  projectBudgets: {},
};

const DEFAULTS: SmoConfig = {
  strategy: 'local_first',
  preferredProvider: null,
  disabledProviders: [],
  economic: ECONOMIC_DEFAULTS,
};

function migrateEconomic(raw: unknown): EconomicConfig {
  if (!raw || typeof raw !== 'object') return ECONOMIC_DEFAULTS;
  const e = raw as Record<string, unknown>;
  return {
    defaultAuthMode: e.defaultAuthMode === 'per_operation' || e.defaultAuthMode === 'per_project' || e.defaultAuthMode === 'global' ? e.defaultAuthMode : ECONOMIC_DEFAULTS.defaultAuthMode,
    globalAuthEnabled: typeof e.globalAuthEnabled === 'boolean' ? e.globalAuthEnabled : ECONOMIC_DEFAULTS.globalAuthEnabled,
    globalDailyBudgetUsd: typeof e.globalDailyBudgetUsd === 'number' ? e.globalDailyBudgetUsd : ECONOMIC_DEFAULTS.globalDailyBudgetUsd,
    projectBudgets: e.projectBudgets && typeof e.projectBudgets === 'object' ? Object.fromEntries(Object.entries(e.projectBudgets as Record<string, unknown>).filter(([, v]) => typeof v === 'number')) as Record<string, number> : ECONOMIC_DEFAULTS.projectBudgets,
  };
}

export const useSmoConfig = create<SmoConfigState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      update: (partial) => set((s) => ({ ...s, ...partial })),
      updateEconomic: (partial) => set((s) => ({ ...s, economic: { ...s.economic, ...partial } })),
    }),
    {
      name: 'pyrohorns-smo-config',
      storage: persistStorage,
      version: 2,
      migrate: (persisted: unknown, version: number) => {
        if (!persisted || typeof persisted !== 'object') return { ...DEFAULTS };
        const p = persisted as Record<string, unknown>;
        const base = {
          strategy: p.strategy === 'local_first' || p.strategy === 'capability_first' || p.strategy === 'manual' ? p.strategy : DEFAULTS.strategy,
          preferredProvider: typeof p.preferredProvider === 'string' ? p.preferredProvider : DEFAULTS.preferredProvider,
          disabledProviders: Array.isArray(p.disabledProviders) ? p.disabledProviders.filter((x): x is string => typeof x === 'string') : DEFAULTS.disabledProviders,
        };
        if (version < 2) return { ...base, economic: ECONOMIC_DEFAULTS };
        return { ...base, economic: migrateEconomic(p.economic) };
      },
    },
  ),
);
