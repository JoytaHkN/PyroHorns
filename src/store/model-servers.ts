import { create } from 'zustand';
import type { ServerKind } from '@/lib/model-servers';

export interface RunningServer {
  kind: ServerKind;
  baseURL: string;
  /** Modelo que sirve (el alias de llama-server o el nombre de Ollama). */
  model: string;
  context?: number;
}

/** Los servidores de modelos encendidos ahora mismo (no se guarda: al cerrar la app se apagan con Debian). */
interface State {
  running: RunningServer[];
  start: (s: RunningServer) => void;
  stop: (kind: ServerKind) => void;
}

export const useModelServers = create<State>((set) => ({
  running: [],
  start: (s) => set((st) => ({ running: [...st.running.filter((r) => r.kind !== s.kind), s] })),
  stop: (kind) => set((st) => ({ running: st.running.filter((r) => r.kind !== kind) })),
}));

/** Para DeepSeek Harness: `local:<tipo>:<modelo>`. */
export const localServerInfos = (): { id: string; baseURL: string; context?: number }[] =>
  useModelServers.getState().running.map((r) => ({ id: r.kind, baseURL: r.baseURL, ...(r.context ? { context: r.context } : {}) }));

export const localModelIds = (): { id: string; label: string }[] =>
  useModelServers.getState().running.map((r) => ({ id: `local:${r.kind}:${r.model}`, label: `Servidor local (${r.kind === 'llama' ? 'llama.cpp' : 'Ollama'}) · ${r.model}` }));
