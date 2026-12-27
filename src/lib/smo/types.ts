// SMO-1: tipos compartidos entre componentes del Smart Model Orchestrator.

export type CostTier = 'free_confirmed' | 'free_limited' | 'paid' | 'unknown';

export interface ModelCostInfo {
  tier: CostTier;
  perMillionTokens: { input: number; output: number } | null;
  conditions: string | null;
  verified: { source: string; date: string } | null;
}

export interface ModelCapabilities {
  chat: boolean;
  thinking: boolean;
  tools: boolean;
  vision: boolean;
  imagegen: boolean;
  streaming: boolean;
  maxContext: number | null;
}

export interface CatalogModel {
  id: string;
  name: string;
  provider: string;
  apiModel: string;
  capabilities: ModelCapabilities;
  cost: ModelCostInfo;
  local?: {
    bytes: number;
    quant: string;
    kvKBPerToken: number;
    defaultCtx: number;
    deepCtx: number;
  };
}

export interface ProviderEntry {
  id: string;
  name: string;
  kind: 'cloud' | 'local-server' | 'my-pc';
  keyless: boolean;
  chatUrl: string;
  models: import('../../data/cloud-catalog').CloudModelEntry[];
  unavailable: string | null;
}

export type ResourceKind =
  | 'mcp-server'
  | 'terminal'
  | 'repository'
  | 'local-server'
  | 'connection';

export interface ResourceEntry {
  id: string;
  kind: ResourceKind;
  name: string;
  status: 'configured' | 'available' | 'unavailable' | 'unknown';
  details: Record<string, string>;
}

export type ErrorCategory =
  | 'rate_limit'
  | 'quota_exhausted'
  | 'insufficient_funds'
  | 'auth_error'
  | 'payload_too_large'
  | 'server_error'
  | 'timeout'
  | 'network'
  | 'unknown';
