// SMO-6: UsageAnalytics — registro de consumo desglosado por agente, proveedor, modelo y proyecto.
// No almacena credenciales (S5-B, S9). Los precios son estimaciones o unknown, nunca inventados.
// Persiste en AsyncStorage; se restaura en startup.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WorkshopAgent } from '../../store/agent';

export interface UsageRecord {
  id: string;
  agent: WorkshopAgent | 'chat';
  provider: string;
  model: string;
  projectPath: string | null;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
  reservationId: string | null;
  durationMs: number | null;
  result: 'ok' | 'error' | 'aborted' | null;
  timestamp: number;
}

export interface UsageSummary {
  totalRecords: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalEstimatedCostUsd: number;
  unknownCostCount: number;
  successCount: number;
  errorCount: number;
  byProvider: Record<string, { records: number; inputTokens: number; outputTokens: number; costUsd: number }>;
  byAgent: Record<string, { records: number; inputTokens: number; outputTokens: number; costUsd: number }>;
  byModel: Record<string, { records: number; inputTokens: number; outputTokens: number; costUsd: number }>;
  byProject: Record<string, { records: number; inputTokens: number; outputTokens: number; costUsd: number }>;
}

const MAX_RECORDS = 500;
const STORAGE_KEY = 'pyrohorns-smo-analytics';
let seq = 0;
const records: UsageRecord[] = [];
let persistQueued = false;

function schedulePersist(): void {
  if (persistQueued) return;
  persistQueued = true;
  queueMicrotask(() => {
    persistQueued = false;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ records: records.slice(-MAX_RECORDS), seq })).catch(() => {});
  });
}

function addToGroup(
  group: Record<string, { records: number; inputTokens: number; outputTokens: number; costUsd: number }>,
  key: string,
  r: UsageRecord,
): void {
  const existing = group[key] ?? { records: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
  existing.records++;
  existing.inputTokens += r.inputTokens;
  existing.outputTokens += r.outputTokens;
  existing.costUsd += r.estimatedCostUsd ?? 0;
  group[key] = existing;
}

export const usageAnalytics = {
  record(opts: Omit<UsageRecord, 'id' | 'timestamp'>): string {
    const id = `usage_${++seq}_${Date.now()}`;
    const r: UsageRecord = { ...opts, id, timestamp: Date.now() };
    records.push(r);
    if (records.length > MAX_RECORDS) records.shift();
    schedulePersist();
    return id;
  },

  summary(since?: number): UsageSummary {
    const filtered = since ? records.filter((r) => r.timestamp >= since) : records;
    const s: UsageSummary = {
      totalRecords: filtered.length,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalEstimatedCostUsd: 0,
      unknownCostCount: 0,
      successCount: 0,
      errorCount: 0,
      byProvider: {},
      byAgent: {},
      byModel: {},
      byProject: {},
    };
    for (const r of filtered) {
      s.totalInputTokens += r.inputTokens;
      s.totalOutputTokens += r.outputTokens;
      if (r.estimatedCostUsd !== null) s.totalEstimatedCostUsd += r.estimatedCostUsd;
      else s.unknownCostCount++;
      if (r.result === 'ok') s.successCount++;
      else if (r.result === 'error') s.errorCount++;
      addToGroup(s.byProvider, r.provider, r);
      addToGroup(s.byAgent, r.agent, r);
      addToGroup(s.byModel, r.model, r);
      if (r.projectPath) addToGroup(s.byProject, r.projectPath, r);
    }
    return s;
  },

  recent(count = 20): UsageRecord[] {
    return records.slice(-count);
  },

  forProject(path: string): UsageRecord[] {
    return records.filter((r) => r.projectPath === path);
  },

  today(): UsageRecord[] {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return records.filter((r) => r.timestamp >= start.getTime());
  },

  async restore(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as { records?: UsageRecord[]; seq?: number };
      if (typeof data.seq === 'number') seq = data.seq;
      if (Array.isArray(data.records)) {
        for (const r of data.records) {
          if (r && r.id) records.push(r);
        }
      }
    } catch { /* corrupto o inexistente */ }
  },

  clear(): void {
    records.length = 0;
    seq = 0;
    schedulePersist();
  },
};
