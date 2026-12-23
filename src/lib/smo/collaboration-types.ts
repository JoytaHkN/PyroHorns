// SMO-8: Tipos de colaboración multiagente.

import type { WorkshopAgent } from '../../store/agent';
import type { Access } from '../workshop';

export type CollaborationRole = 'supervisor' | 'implementor' | 'reviewer' | 'assistant';
export type SessionStatus = 'active' | 'paused' | 'completed' | 'failed';
export type HandoffReason = 'delegation' | 'failover' | 'completion' | 'escalation' | 'unavailable';

export interface AgentParticipant {
  agent: WorkshopAgent;
  role: CollaborationRole;
  effectiveAccess: Access;
  provider: string | null;
  model: string | null;
  joinedAt: number;
  active: boolean;
}

export interface SharedTaskContext {
  taskDescription: string;
  goals: string[];
  constraints: string[];
  operationsPerformed: string[];
  artifacts: ArtifactRecord[];
  sharedData: Record<string, unknown>;
}

export interface ArtifactRecord {
  path: string;
  owner: WorkshopAgent;
  operation: 'read' | 'write' | 'create' | 'delete';
  timestamp: number;
  locked: boolean;
}

export interface AgentHandoff {
  id: string;
  from: WorkshopAgent;
  to: WorkshopAgent;
  reason: HandoffReason;
  context: SharedTaskContext;
  status: 'pending' | 'accepted' | 'rejected' | 'completed';
  createdAt: number;
  completedAt: number | null;
}

export interface CollaborationSession {
  id: string;
  conversationId: string;
  projectPath: string | null;
  participants: AgentParticipant[];
  context: SharedTaskContext;
  handoffs: AgentHandoff[];
  status: SessionStatus;
  createdAt: number;
  updatedAt: number;
}

export interface DelegateRequest {
  sessionId: string;
  from: WorkshopAgent;
  to: WorkshopAgent;
  task: string;
  artifacts?: string[];
  constraints?: string[];
}

export interface DelegateResult {
  success: boolean;
  handoffId: string | null;
  reason: string;
}
