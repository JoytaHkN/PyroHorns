// SMO-8: MultiAgentCollaborationManager — coordinación de múltiples agentes en una sesión.
// El modo de agente único se mantiene sin cambios; la colaboración es optativa.
// Cada agente opera dentro de su effectiveAccess; un supervisor no adquiere permisos extra.
// Todo consumo pagado pasa por CostGuard. Ninguna delegación amplía una autorización económica.

import type { WorkshopAgent } from '../../store/agent';
import type {
  AgentHandoff,
  AgentParticipant,
  ArtifactRecord,
  CollaborationRole,
  CollaborationSession,
  DelegateRequest,
  DelegateResult,
  SharedTaskContext,
} from './collaboration-types';
import { permissionBridge } from './permissions';
import { agentAdapter } from './agent-adapter';

let sessionSeq = 0;
let handoffSeq = 0;
const sessions = new Map<string, CollaborationSession>();
const artifactLocks = new Map<string, WorkshopAgent>();
const listeners: ((session: CollaborationSession) => void)[] = [];

function emptyContext(task: string): SharedTaskContext {
  return {
    taskDescription: task,
    goals: [],
    constraints: [],
    operationsPerformed: [],
    artifacts: [],
    sharedData: {},
  };
}

export const collaborationManager = {
  createSession(opts: {
    conversationId: string;
    projectPath?: string;
    task: string;
    supervisor: WorkshopAgent;
    participants?: { agent: WorkshopAgent; role: CollaborationRole }[];
  }): CollaborationSession {
    const id = `collab_${++sessionSeq}_${Date.now()}`;
    const supervisorAccess = permissionBridge.effectiveAccess(opts.supervisor, 'full');

    const participantList: AgentParticipant[] = [
      {
        agent: opts.supervisor,
        role: 'supervisor',
        effectiveAccess: supervisorAccess,
        provider: null,
        model: null,
        joinedAt: Date.now(),
        active: true,
      },
    ];

    for (const p of opts.participants ?? []) {
      const access = permissionBridge.effectiveAccess(p.agent, 'full');
      participantList.push({
        agent: p.agent,
        role: p.role,
        effectiveAccess: access,
        provider: null,
        model: null,
        joinedAt: Date.now(),
        active: true,
      });
    }

    const session: CollaborationSession = {
      id,
      conversationId: opts.conversationId,
      projectPath: opts.projectPath ?? null,
      participants: participantList,
      context: emptyContext(opts.task),
      handoffs: [],
      status: 'active',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    sessions.set(id, session);
    for (const cb of listeners) cb(session);
    return session;
  },

  delegate(req: DelegateRequest): DelegateResult {
    const session = sessions.get(req.sessionId);
    if (!session || session.status !== 'active') {
      return { success: false, handoffId: null, reason: 'Sesión no activa.' };
    }

    const fromP = session.participants.find((p) => p.agent === req.from);
    if (!fromP) return { success: false, handoffId: null, reason: `${req.from} no participa en esta sesión.` };

    // El delegado opera dentro de SUS permisos, no los del supervisor
    const toAccess = permissionBridge.effectiveAccess(req.to, 'full');
    agentAdapter.info(req.to);

    // Verificar que el receptor esté en la sesión (o añadirlo)
    let toP = session.participants.find((p) => p.agent === req.to);
    if (!toP) {
      toP = {
        agent: req.to,
        role: 'implementor',
        effectiveAccess: toAccess,
        provider: null,
        model: null,
        joinedAt: Date.now(),
        active: true,
      };
      session.participants.push(toP);
    }

    // Verificar bloqueos de artefactos
    for (const path of req.artifacts ?? []) {
      const owner = artifactLocks.get(path);
      if (owner && owner !== req.from && owner !== req.to) {
        return { success: false, handoffId: null, reason: `El archivo «${path}» está bloqueado por ${owner}.` };
      }
    }

    const handoffId = `hoff_${++handoffSeq}_${Date.now()}`;
    const handoff: AgentHandoff = {
      id: handoffId,
      from: req.from,
      to: req.to,
      reason: 'delegation',
      context: { ...session.context },
      status: 'pending',
      createdAt: Date.now(),
      completedAt: null,
    };

    session.handoffs.push(handoff);
    session.updatedAt = Date.now();

    // Bloquear artefactos para el receptor
    for (const path of req.artifacts ?? []) {
      artifactLocks.set(path, req.to);
    }

    for (const cb of listeners) cb(session);
    return { success: true, handoffId, reason: `Tarea delegada a ${req.to}.` };
  },

  completeHandoff(sessionId: string, handoffId: string): boolean {
    const session = sessions.get(sessionId);
    if (!session) return false;
    const h = session.handoffs.find((hh) => hh.id === handoffId);
    if (!h || h.status !== 'pending') return false;
    h.status = 'completed';
    h.completedAt = Date.now();
    session.updatedAt = Date.now();

    // Liberar artefactos del receptor
    for (const [path, owner] of artifactLocks.entries()) {
      if (owner === h.to) artifactLocks.delete(path);
    }

    for (const cb of listeners) cb(session);
    return true;
  },

  recordOperation(sessionId: string, operation: string): void {
    const session = sessions.get(sessionId);
    if (!session) return;
    if (!session.context.operationsPerformed.includes(operation)) {
      session.context.operationsPerformed.push(operation);
      session.updatedAt = Date.now();
    }
  },

  recordArtifact(sessionId: string, record: ArtifactRecord): void {
    const session = sessions.get(sessionId);
    if (!session) return;
    session.context.artifacts.push(record);
    session.updatedAt = Date.now();
  },

  lockArtifact(path: string, agent: WorkshopAgent): boolean {
    const owner = artifactLocks.get(path);
    if (owner && owner !== agent) return false;
    artifactLocks.set(path, agent);
    return true;
  },

  unlockArtifact(path: string, agent: WorkshopAgent): boolean {
    const owner = artifactLocks.get(path);
    if (owner !== agent) return false;
    artifactLocks.delete(path);
    return true;
  },

  releaseAllLocks(agent: WorkshopAgent): void {
    for (const [path, owner] of artifactLocks.entries()) {
      if (owner === agent) artifactLocks.delete(path);
    }
  },

  isArtifactLocked(path: string): WorkshopAgent | null {
    return artifactLocks.get(path) ?? null;
  },

  hasOperation(sessionId: string, operation: string): boolean {
    const session = sessions.get(sessionId);
    return session?.context.operationsPerformed.includes(operation) ?? false;
  },

  get(id: string): CollaborationSession | null {
    const s = sessions.get(id);
    return s ?? null;
  },

  active(): CollaborationSession[] {
    return [...sessions.values()].filter((s) => s.status === 'active');
  },

  complete(id: string): void {
    const s = sessions.get(id);
    if (!s) return;
    s.status = 'completed';
    s.updatedAt = Date.now();
    // Liberar todos los artefactos
    for (const p of s.participants) {
      this.releaseAllLocks(p.agent);
    }
    for (const cb of listeners) cb(s);
  },

  pause(id: string): void {
    const s = sessions.get(id);
    if (!s || s.status !== 'active') return;
    s.status = 'paused';
    s.updatedAt = Date.now();
    for (const cb of listeners) cb(s);
  },

  resume(id: string): void {
    const s = sessions.get(id);
    if (!s || s.status !== 'paused') return;
    s.status = 'active';
    s.updatedAt = Date.now();
    for (const cb of listeners) cb(s);
  },

  onSessionChange(cb: (session: CollaborationSession) => void): () => void {
    listeners.push(cb);
    return () => {
      const idx = listeners.indexOf(cb);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },
};
