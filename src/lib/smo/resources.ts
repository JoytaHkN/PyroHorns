// SMO-1: ResourceRegistry — inventario de lectura de recursos externos.

import { readMcpFile } from '../mcp-servers';
import { parseMcpConfig } from '../mcp-config';
import { useModelServers } from '../../store/model-servers';
import type { ResourceEntry, ResourceKind } from './types';

async function mcpResources(hostRoot: string): Promise<ResourceEntry[]> {
  const raw = await readMcpFile(hostRoot);
  if (!raw) return [];
  const servers = parseMcpConfig(raw);
  return servers.map((s) => ({
    id: `mcp:${s.name}`,
    kind: 'mcp-server' as const,
    name: s.name,
    status: 'configured' as const,
    details: {
      command: s.command,
      args: (s.args ?? []).join(' '),
    },
  }));
}

function localServerResources(): ResourceEntry[] {
  const running = useModelServers.getState().running;
  return running.map((s) => ({
    id: `server:${s.kind}`,
    kind: 'local-server' as const,
    name: s.kind === 'llama' ? 'llama.cpp' : 'Ollama',
    status: 'available' as const,
    details: {
      baseURL: s.baseURL,
      model: s.model,
    },
  }));
}

export function createResourceRegistry(hostRoot: string) {
  return {
    async all(): Promise<ResourceEntry[]> {
      const mcp = await mcpResources(hostRoot);
      return [...mcp, ...localServerResources()];
    },

    async byKind(kind: ResourceKind): Promise<ResourceEntry[]> {
      const all = await this.all();
      return all.filter((r) => r.kind === kind);
    },

    async refresh(): Promise<void> {
      // Re-evalúa al llamar a all(); sin caché interna.
    },
  };
}
