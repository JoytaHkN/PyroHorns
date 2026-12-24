// SMO-5: TaskContinuityManager — estado estructurado de tareas y recuperación tras fallos.
// Checkpoints persistentes en AsyncStorage (D-SMO-1). Se restauran en startup.
// Las operaciones con estado unknown no se repiten automáticamente.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WorkshopAgent } from '../../store/agent';
import { agentAdapter } from './agent-adapter';
import { continuityFs } from './continuity-fs';

export type TaskStatus = 'running' | 'completed' | 'failed' | 'interrupted' | 'unknown';

export interface TaskCheckpoint {
  id: string;
  taskId: string;
  agent: WorkshopAgent;
  provider: string | null;
  model: string | null;
  status: TaskStatus;
  lastMessage: string | null;
  operationsPerformed: string[];
  createdAt: number;
  updatedAt: number;
  reservationId: string | null;
  conversationId: string | null;
  projectPath: string | null;
}

export interface RecoveryInfo {
  checkpoint: TaskCheckpoint;
  canResume: boolean;
  resumeStrategy: 'full' | 'assisted' | 'manual';
  reason: string;
}

const STORAGE_KEY = 'pyrohorns-smo-checkpoints';

let checkpointSeq = 0;
const checkpoints = new Map<string, TaskCheckpoint>();
const listeners: ((cp: TaskCheckpoint) => void)[] = [];
let persistQueued = false;

function buildPersisted(): string {
  return JSON.stringify({ checkpoints: [...checkpoints.values()], seq: checkpointSeq });
}

function schedulePersist(): void {
  if (persistQueued) return;
  persistQueued = true;
  queueMicrotask(() => {
    persistQueued = false;
    AsyncStorage.setItem(STORAGE_KEY, buildPersisted()).catch(() => {});
  });
}

function newTaskId(agent: WorkshopAgent): string {
  return `task_${agent}_${++checkpointSeq}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export const taskContinuity = {
  createCheckpoint(opts: {
    taskId?: string;
    agent: WorkshopAgent;
    provider?: string;
    model?: string;
    conversationId?: string;
    projectPath?: string;
    reservationId?: string;
  }): TaskCheckpoint {
    const id = `cp_${++checkpointSeq}_${Date.now()}`;
    const cp: TaskCheckpoint = {
      id,
      taskId: opts.taskId ?? newTaskId(opts.agent),
      agent: opts.agent,
      provider: opts.provider ?? null,
      model: opts.model ?? null,
      status: 'running',
      lastMessage: null,
      operationsPerformed: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      reservationId: opts.reservationId ?? null,
      conversationId: opts.conversationId ?? null,
      projectPath: opts.projectPath ?? null,
    };
    checkpoints.set(id, cp);
    schedulePersist();
    if (cp.projectPath) continuityFs.saveCheckpoint(cp.projectPath, cp);
    return cp;
  },

  update(id: string, patch: Partial<Pick<TaskCheckpoint, 'status' | 'lastMessage' | 'operationsPerformed' | 'reservationId'>>): void {
    const cp = checkpoints.get(id);
    if (!cp) return;
    const updated = { ...cp, ...patch, updatedAt: Date.now() };
    checkpoints.set(id, updated);
    schedulePersist();
    if (updated.projectPath) continuityFs.saveCheckpoint(updated.projectPath, updated);
    for (const cb of listeners) cb(updated);
  },

  recordOperation(id: string, operation: string): void {
    const cp = checkpoints.get(id);
    if (!cp) return;
    if (cp.operationsPerformed.includes(operation)) return;
    this.update(id, { operationsPerformed: [...cp.operationsPerformed, operation] });
  },

  complete(id: string): void {
    this.update(id, { status: 'completed' });
  },

  fail(id: string): void {
    this.update(id, { status: 'failed' });
  },

  interrupt(id: string): void {
    this.update(id, { status: 'interrupted' });
  },

  markUnknown(id: string): void {
    this.update(id, { status: 'unknown' });
  },

  get(id: string): TaskCheckpoint | null {
    return checkpoints.get(id) ?? null;
  },

  forTask(taskId: string): TaskCheckpoint[] {
    return [...checkpoints.values()].filter((cp) => cp.taskId === taskId);
  },

  active(): TaskCheckpoint[] {
    return [...checkpoints.values()].filter((cp) => cp.status === 'running');
  },

  interrupted(): TaskCheckpoint[] {
    return [...checkpoints.values()].filter((cp) => cp.status === 'interrupted' || cp.status === 'unknown');
  },

  recoveryInfo(id: string): RecoveryInfo | null {
    const cp = checkpoints.get(id);
    if (!cp) return null;
    if (cp.status !== 'interrupted' && cp.status !== 'unknown' && cp.status !== 'failed') return null;

    const info = agentAdapter.info(cp.agent);
    if (cp.status === 'unknown') {
      return {
        checkpoint: cp,
        canResume: false,
        resumeStrategy: 'manual',
        reason: 'Estado desconocido: verificar manualmente antes de reanudar.',
      };
    }

    if (info.transferCapability === 'full') {
      return {
        checkpoint: cp,
        canResume: true,
        resumeStrategy: 'full',
        reason: `${cp.agent} admite continuidad completa.`,
      };
    }

    if (info.transferCapability === 'assisted') {
      return {
        checkpoint: cp,
        canResume: true,
        resumeStrategy: 'assisted',
        reason: `${cp.agent} admite continuidad asistida (reconstrucción de mensajes).`,
      };
    }

    return {
      checkpoint: cp,
      canResume: false,
      resumeStrategy: 'manual',
      reason: `${cp.agent} no admite transferencia de contexto.`,
    };
  },

  hasOperation(id: string, operation: string): boolean {
    const cp = checkpoints.get(id);
    return cp?.operationsPerformed.includes(operation) ?? false;
  },

  onCheckpointChange(cb: (cp: TaskCheckpoint) => void): () => void {
    listeners.push(cb);
    return () => {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },

  /** Restaurar desde AsyncStorage. Los que estaban 'running' al cerrar pasan a 'interrupted'. */
  async restore(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as { checkpoints?: TaskCheckpoint[]; seq?: number };
      if (typeof data.seq === 'number') checkpointSeq = data.seq;
      if (Array.isArray(data.checkpoints)) {
        for (const cp of data.checkpoints) {
          if (!cp || !cp.id) continue;
          // Los que estaban running al cerrar: el cierre fue inesperado → interrupted.
          if (cp.status === 'running') cp.status = 'interrupted';
          checkpoints.set(cp.id, cp);
        }
      }
    } catch { /* corrupto o inexistente */ }
  },

  async restoreFromFs(projectPath: string): Promise<TaskCheckpoint[]> {
    const loaded = await continuityFs.loadCheckpoints(projectPath);
    for (const cp of loaded) {
      if (checkpoints.has(cp.id)) continue;
      if (cp.status === 'running') cp.status = 'interrupted';
      checkpoints.set(cp.id, cp);
    }
    if (loaded.length > 0) schedulePersist();
    if (continuityFs.hasGit(projectPath)) void continuityFs.gitignoreEntry(projectPath);
    return loaded;
  },

  /** Limpiar checkpoints completados/settled (mantenimiento). */
  prune(): void {
    for (const [id, cp] of checkpoints) {
      if (cp.status === 'completed' || cp.status === 'failed') {
        if (Date.now() - cp.updatedAt > 24 * 60 * 60 * 1000) checkpoints.delete(id);
      }
    }
    schedulePersist();
  },

  clear(): void {
    checkpoints.clear();
    checkpointSeq = 0;
    schedulePersist();
  },
};
