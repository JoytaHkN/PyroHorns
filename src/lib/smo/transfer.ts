// SMO — TransferManager: preparación y ejecución de transferencias entre agentes.
// Genera un paquete de contexto que cualquier agente receptor puede interpretar.
// Persiste el historial en AsyncStorage para sobrevivir al reinicio.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WorkshopAgent } from '../../store/agent';
import { agentAdapter, type TransferCapability } from './agent-adapter';
import { taskContinuity, type TaskCheckpoint } from './continuity';
import { quotaManager } from './quota';
import { notificationManager } from './notifications';
import { continuityFs } from './continuity-fs';

export type TransferReason = 'quota_critical' | 'quota_exhausted' | 'execution_error' | 'agent_unavailable' | 'manual';
export type TransferStatus = 'preparing' | 'ready' | 'executing' | 'completed' | 'failed' | 'cancelled';
export type SelectionPolicy = 'local_first' | 'capability_first';

export interface TransferPackage {
  id: string;
  taskId: string;
  reason: TransferReason;
  status: TransferStatus;
  fromAgent: WorkshopAgent;
  toAgent: WorkshopAgent | null;
  projectPath: string | null;
  conversationId: string | null;
  checkpoint: TaskCheckpoint | null;
  context: TransferContext;
  createdAt: number;
  completedAt: number | null;
}

export interface TransferContext {
  taskDescription: string;
  operationsCompleted: string[];
  operationsPending: string[];
  filesModified: string[];
  decisions: string[];
  errors: string[];
  lastMessage: string | null;
  nextAction: string | null;
}

export interface AgentCandidate {
  agent: WorkshopAgent;
  capability: TransferCapability;
  available: boolean;
  quotaOk: boolean;
  paid: boolean;
  score: number;
}

/** Proveedor cuya cuota gasta cada agente de línea de comandos (la cuota se guarda por proveedor, no por agente).
 *  `dsh`, `cloud` y `local` no tienen uno fijo: sin datos de cuota cuentan como disponibles.
 *  Codex (cuenta de ChatGPT) y Antigravity (suscripción de Google) llevan una clave propia: su cupo no es el de la API de
 *  OpenAI ni el de Gemini, y marcarlos agotados no debe frenar a la Nube con esas claves. */
export const AGENT_QUOTA_PROVIDER: Partial<Record<WorkshopAgent, string>> = {
  claude: 'anthropic',
  codex: 'codex',
  opencode: 'opencode',
  agy: 'antigravity',
};

const STORAGE_KEY = 'pyrohorns-smo-transfers';
const MAX_HISTORY = 30;

let transferSeq = 0;
const transfers = new Map<string, TransferPackage>();
const listeners: ((t: TransferPackage) => void)[] = [];

function notify(t: TransferPackage): void {
  for (const cb of listeners) cb(t);
}

async function persist(): Promise<void> {
  const data = [...transfers.values()].slice(-MAX_HISTORY);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ transfers: data, seq: transferSeq })).catch(() => {});
  for (const t of data) {
    if (t.projectPath) continuityFs.saveTransfer(t.projectPath, t);
  }
}

export const transferManager = {
  prepare(opts: {
    reason: TransferReason;
    fromAgent: WorkshopAgent;
    projectPath: string | null;
    conversationId?: string;
    checkpointId?: string;
    context?: Partial<TransferContext>;
  }): TransferPackage {
    const id = `xfer_${++transferSeq}_${Date.now()}`;
    const checkpoint = opts.checkpointId ? taskContinuity.get(opts.checkpointId) : null;

    const pkg: TransferPackage = {
      id,
      taskId: checkpoint?.taskId ?? `task_${Date.now()}`,
      reason: opts.reason,
      status: 'preparing',
      fromAgent: opts.fromAgent,
      toAgent: null,
      projectPath: opts.projectPath,
      conversationId: opts.conversationId ?? checkpoint?.conversationId ?? null,
      checkpoint,
      context: {
        taskDescription: opts.context?.taskDescription ?? '',
        operationsCompleted: opts.context?.operationsCompleted ?? checkpoint?.operationsPerformed ?? [],
        operationsPending: opts.context?.operationsPending ?? [],
        filesModified: opts.context?.filesModified ?? [],
        decisions: opts.context?.decisions ?? [],
        errors: opts.context?.errors ?? [],
        lastMessage: opts.context?.lastMessage ?? checkpoint?.lastMessage ?? null,
        nextAction: opts.context?.nextAction ?? null,
      },
      createdAt: Date.now(),
      completedAt: null,
    };

    transfers.set(id, pkg);
    // En memoria también hay tope: a disco ya solo iban los últimos MAX_HISTORY. Se descartan los más antiguos que ya terminaron.
    if (transfers.size > MAX_HISTORY * 2) {
      for (const [oldId, t] of transfers) {
        if (transfers.size <= MAX_HISTORY) break;
        if (t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled') transfers.delete(oldId);
      }
    }
    void persist();
    notify(pkg);
    return pkg;
  },

  findCandidates(exclude: WorkshopAgent, policy: SelectionPolicy = 'local_first'): AgentCandidate[] {
    const all = agentAdapter.all().filter((a) => a.id !== exclude);

    const candidates: AgentCandidate[] = all.map((a) => {
      const quota = quotaManager.alertLevel(AGENT_QUOTA_PROVIDER[a.id] ?? a.id);
      const quotaOk = quota === 'none' || quota === 'warning';
      const paid = a.kind === 'http';

      let score = 0;
      if (a.transferCapability === 'full') score += 30;
      else if (a.transferCapability === 'assisted') score += 15;
      if (quotaOk) score += 20;
      if (!paid) score += 10;
      if (a.supportsContinuity) score += 10;

      if (policy === 'local_first') {
        if (a.kind === 'local') score += 25;
        else if (a.kind === 'cli') score += 15;
      } else {
        if (a.transferCapability === 'full') score += 15;
      }

      return {
        agent: a.id,
        capability: a.transferCapability,
        available: true,
        quotaOk,
        paid,
        score,
      };
    });

    return candidates.sort((a, b) => b.score - a.score);
  },

  selectTarget(transferId: string, policy: SelectionPolicy = 'local_first'): WorkshopAgent | null {
    const pkg = transfers.get(transferId);
    if (!pkg) return null;

    const candidates = this.findCandidates(pkg.fromAgent, policy);
    const best = candidates.find((c) => c.quotaOk && !c.paid) ?? candidates.find((c) => c.quotaOk) ?? null;

    if (best) {
      pkg.toAgent = best.agent;
      pkg.status = 'ready';
      void persist();
      notify(pkg);
      notificationManager.emit('failover', `Transferencia preparada`, `De ${pkg.fromAgent} a ${best.agent}: ${pkg.reason}.`);
    }

    return best?.agent ?? null;
  },

  /** Fija el destino elegido por quien transfiere (el relevo de Claude Code elige con su propia lista). */
  assign(transferId: string, agent: WorkshopAgent): boolean {
    const pkg = transfers.get(transferId);
    if (!pkg || pkg.status !== 'preparing') return false;
    pkg.toAgent = agent;
    pkg.status = 'ready';
    void persist();
    notify(pkg);
    return true;
  },

  execute(transferId: string): boolean {
    const pkg = transfers.get(transferId);
    if (!pkg || pkg.status !== 'ready' || !pkg.toAgent) return false;

    pkg.status = 'executing';
    void persist();
    notify(pkg);
    return true;
  },

  complete(transferId: string): void {
    const pkg = transfers.get(transferId);
    if (!pkg) return;
    pkg.status = 'completed';
    pkg.completedAt = Date.now();
    void persist();
    notify(pkg);
  },

  fail(transferId: string): void {
    const pkg = transfers.get(transferId);
    if (!pkg) return;
    pkg.status = 'failed';
    pkg.completedAt = Date.now();
    void persist();
    notify(pkg);
  },

  cancel(transferId: string): void {
    const pkg = transfers.get(transferId);
    if (!pkg || pkg.status === 'completed') return;
    pkg.status = 'cancelled';
    pkg.completedAt = Date.now();
    void persist();
    notify(pkg);
  },

  get(id: string): TransferPackage | null {
    return transfers.get(id) ?? null;
  },

  active(): TransferPackage[] {
    return [...transfers.values()].filter((t) => t.status !== 'completed' && t.status !== 'failed' && t.status !== 'cancelled');
  },

  history(): TransferPackage[] {
    return [...transfers.values()];
  },

  onTransfer(cb: (t: TransferPackage) => void): () => void {
    listeners.push(cb);
    return () => {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },

  async restore(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as { transfers?: TransferPackage[]; seq?: number };
      if (typeof data.seq === 'number') transferSeq = data.seq;
      if (Array.isArray(data.transfers)) {
        for (const t of data.transfers) {
          if (!t || !t.id) continue;
          if (t.status === 'executing' || t.status === 'preparing') t.status = 'failed';
          transfers.set(t.id, t);
        }
      }
    } catch { /* corrupto o inexistente */ }
  },

  async restoreFromFs(projectPath: string): Promise<TransferPackage[]> {
    const loaded = await continuityFs.loadTransfers(projectPath);
    for (const t of loaded) {
      if (transfers.has(t.id)) continue;
      if (t.status === 'executing' || t.status === 'preparing') t.status = 'failed';
      transfers.set(t.id, t);
    }
    return loaded;
  },

  clear(): void {
    transfers.clear();
    transferSeq = 0;
    void persist();
  },
};
