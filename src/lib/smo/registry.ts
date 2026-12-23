// SMO-1: ProviderRegistry — inventario unificado de proveedores de inferencia.

import { CLOUD_COMPANIES } from '../../data/cloud-catalog';
import { MY_PC } from '../../data/my-pc';
import { useModelServers } from '../../store/model-servers';
import type { ProviderEntry } from './types';

type Unsubscribe = () => void;

function cloudEntries(): ProviderEntry[] {
  return CLOUD_COMPANIES.map((c) => ({
    id: c.id,
    name: c.name,
    kind: 'cloud' as const,
    keyless: c.keyless,
    chatUrl: c.chatUrl,
    models: c.models,
    unavailable: null,
  }));
}

function myPcEntry(): ProviderEntry {
  return {
    id: MY_PC.id,
    name: MY_PC.name,
    kind: 'my-pc' as const,
    keyless: true,
    chatUrl: MY_PC.chatUrl,
    models: MY_PC.models,
    unavailable: null,
  };
}

function localServerEntries(): ProviderEntry[] {
  const running = useModelServers.getState().running;
  return running.map((s) => ({
    id: `local:${s.kind}`,
    name: s.kind === 'llama' ? 'llama.cpp' : 'Ollama',
    kind: 'local-server' as const,
    keyless: true,
    chatUrl: s.baseURL,
    models: [{ apiModel: s.model, name: s.model }],
    unavailable: null,
  }));
}

const listeners = new Set<() => void>();

function notify(): void {
  for (const cb of listeners) cb();
}

export const providerRegistry = {
  all(): ProviderEntry[] {
    return [...cloudEntries(), myPcEntry(), ...localServerEntries()];
  },

  get(id: string): ProviderEntry | undefined {
    return this.all().find((p) => p.id === id);
  },

  available(): ProviderEntry[] {
    return this.all().filter((p) => p.unavailable === null);
  },

  async refresh(): Promise<void> {
    notify();
  },

  subscribe(cb: () => void): Unsubscribe {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
};
