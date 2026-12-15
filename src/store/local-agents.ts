/**
 * Agentes locales: lo que el servidor de OpenCode y `agy` dijeron tener, los favoritos y recientes del selector, y la
 * conversación de cada agente que corresponde a cada chat de la app (para retomarla). Se guarda sin contraseñas.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { registerAgentModels, type LocalModel } from '@/data/models';
import { AGY_PREFIX, OPENCODE_PREFIX, type AgentModelEntry } from '@/lib/local-agents';
import { persistStorage } from './storage';

/** Un modelo de agente como modelo más de la app (así lo ven el chat y el selector). */
export function agentLocalModel(entry: AgentModelEntry): LocalModel | null {
  if (entry.id.startsWith(OPENCODE_PREFIX)) {
    const provider = entry.providerId;
    const model = entry.modelId;
    if (!provider || !model) return null;
    return {
      id: entry.id,
      name: entry.name,
      file: '',
      quant: '',
      bytes: 0,
      role: entry.providerName ? `OpenCode · ${entry.providerName}` : 'OpenCode · local',
      thinking: true,
      tools: true,
      defaultCtx: 200_000,
      deepCtx: 200_000,
      kvKBPerToken: 0,
      localAgent: { runtime: 'opencode', provider, model },
    };
  }
  if (entry.id.startsWith(AGY_PREFIX)) {
    const slug = entry.id.slice(AGY_PREFIX.length);
    if (!slug) return null;
    return {
      id: entry.id,
      name: entry.name,
      file: '',
      quant: '',
      bytes: 0,
      role: 'Antigravity · tu cuenta de Google',
      thinking: true,
      tools: true,
      defaultCtx: 200_000,
      deepCtx: 200_000,
      kvKBPerToken: 0,
      localAgent: { runtime: 'agy', model: slug },
    };
  }
  return null;
}

function apply(state: Pick<State, 'openCode' | 'agy'>): void {
  registerAgentModels([...state.openCode, ...state.agy].map(agentLocalModel).filter((m): m is LocalModel => !!m));
}

interface State {
  /** Modelos que ofreció el servidor local de OpenCode la última vez. */
  openCode: AgentModelEntry[];
  openCodeAt: number;
  /** Modelos de la cuenta de Antigravity (`agy models`). */
  agy: AgentModelEntry[];
  agyAt: number;
  /** Modelos de Codex (solo para el Taller; no son un entorno de chat aparte). */
  codex: AgentModelEntry[];
  codexAt: number;
  favorites: string[];
  recents: string[];
  /** `runtime:conversación de la app` → sesión o conversación de la CLI, para seguir donde iba. */
  sessions: Record<string, string>;
  setOpenCode: (models: AgentModelEntry[]) => void;
  setAgy: (models: AgentModelEntry[]) => void;
  setCodex: (models: AgentModelEntry[]) => void;
  toggleFavorite: (id: string) => void;
  touch: (id: string) => void;
  setSession: (key: string, id: string | null) => void;
}

export const useLocalAgents = create<State>()(
  persist(
    (set, get) => ({
      openCode: [],
      openCodeAt: 0,
      agy: [],
      agyAt: 0,
      codex: [],
      codexAt: 0,
      favorites: [],
      recents: [],
      sessions: {},
      setOpenCode: (openCode) => {
        set({ openCode, openCodeAt: Date.now() });
        apply({ openCode, agy: get().agy });
      },
      setAgy: (agy) => {
        set({ agy, agyAt: Date.now() });
        apply({ openCode: get().openCode, agy });
      },
      setCodex: (codex) => set({ codex, codexAt: Date.now() }),
      toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] })),
      touch: (id) => set((s) => ({ recents: [id, ...s.recents.filter((x) => x !== id)].slice(0, 3) })),
      setSession: (key, id) =>
        set((s) => {
          const sessions = { ...s.sessions };
          if (id) sessions[key] = id;
          else delete sessions[key];
          return { sessions };
        }),
    }),
    {
      name: 'pyrohorns-local-agents',
      storage: persistStorage,
      version: 1,
      onRehydrateStorage: () => (state) => state && apply(state),
    },
  ),
);

/** Sesión externa guardada para un chat y un agente. */
export const sessionOf = (runtime: string, conversation: string): string | undefined => useLocalAgents.getState().sessions[`${runtime}:${conversation}`];

export const saveSession = (runtime: string, conversation: string, id: string | null): void => useLocalAgents.getState().setSession(`${runtime}:${conversation}`, id);
