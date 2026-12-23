// SMO-5: AgentExecutionAdapter — interfaz unificada sobre los 7 agentes del Taller.
// No reescribe store/agent.ts; se integra como capa superior de consulta y coordinación.

import type { WorkshopAgent } from '../../store/agent';
import type { Access } from '../workshop';

export type AgentKind = 'cli' | 'http' | 'local';
export type TransferCapability = 'full' | 'assisted' | 'none';

export interface AgentInfo {
  id: WorkshopAgent;
  kind: AgentKind;
  transferCapability: TransferCapability;
  supportsStreaming: boolean;
  supportsContinuity: boolean;
  defaultAccess: Access;
}

const AGENT_INFO: Record<WorkshopAgent, AgentInfo> = {
  claude: { id: 'claude', kind: 'cli', transferCapability: 'full', supportsStreaming: true, supportsContinuity: true, defaultAccess: 'full' },
  codex: { id: 'codex', kind: 'cli', transferCapability: 'none', supportsStreaming: true, supportsContinuity: false, defaultAccess: 'edits' },
  opencode: { id: 'opencode', kind: 'cli', transferCapability: 'none', supportsStreaming: true, supportsContinuity: false, defaultAccess: 'edits' },
  agy: { id: 'agy', kind: 'cli', transferCapability: 'none', supportsStreaming: true, supportsContinuity: false, defaultAccess: 'full' },
  dsh: { id: 'dsh', kind: 'cli', transferCapability: 'full', supportsStreaming: true, supportsContinuity: true, defaultAccess: 'full' },
  cloud: { id: 'cloud', kind: 'http', transferCapability: 'assisted', supportsStreaming: true, supportsContinuity: true, defaultAccess: 'edits' },
  local: { id: 'local', kind: 'local', transferCapability: 'assisted', supportsStreaming: true, supportsContinuity: true, defaultAccess: 'edits' },
};

export const agentAdapter = {
  info(agent: WorkshopAgent): AgentInfo {
    return AGENT_INFO[agent];
  },

  isCli(agent: WorkshopAgent): boolean {
    return AGENT_INFO[agent].kind === 'cli';
  },

  isHttp(agent: WorkshopAgent): boolean {
    return AGENT_INFO[agent].kind === 'http';
  },

  canTransfer(agent: WorkshopAgent): TransferCapability {
    return AGENT_INFO[agent].transferCapability;
  },

  supportsContinuity(agent: WorkshopAgent): boolean {
    return AGENT_INFO[agent].supportsContinuity;
  },

  all(): AgentInfo[] {
    return Object.values(AGENT_INFO);
  },

  httpAgents(): AgentInfo[] {
    return Object.values(AGENT_INFO).filter((a) => a.kind === 'http');
  },

  cliAgents(): AgentInfo[] {
    return Object.values(AGENT_INFO).filter((a) => a.kind === 'cli');
  },
};
