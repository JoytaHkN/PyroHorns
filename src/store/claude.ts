/** Uso del Taller: límites del plan, gasto por proyecto, actividad por día y los modelos de la cuenta. Se conserva al cerrar. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addLifetimeSpent, addProjectSpent, addResult, current, mergeLimits, modelsFrom, noSpent, quotaStop, rejectedBy, totalSpent, type ClaudeModelInfo, type LifetimeSpent, type Limits, type QuotaStop, type Spent } from '@/lib/claude-usage';
import { DEFAULT_PLAN } from '@/lib/api-cost';
import { dayKey } from '@/lib/calendar';
import { persistStorage } from './storage';
import { quotaManager } from '@/lib/smo/quota';
import { mezclarConsumo } from '@/lib/consumo-pasado';
import { cuentaDe, cupoKey } from '@/lib/cuentas-dobles';
import { useSettings } from './settings';

/** Lo anunciado como rechazado, hasta que la respuesta cierre. */
const rejected = new Map<string, QuotaStop>();
/** El rechazo anunciado para ese proyecto que aún no cerró su respuesta (el relevo lo mira antes de `take`). */
export const pendingRejection = (path: string): QuotaStop | null => rejected.get(path) ?? null;

interface State {
  limits: Limits | null;
  models: ClaudeModelInfo[];
  spent: Record<string, Spent>;
  /** Acumulado histórico; no se elimina al borrar una conversación. */
  lifetime?: LifetimeSpent;
  /** Acumulado de cada proyecto (por su ruta) desde que se usa; tampoco se borra con la conversación. */
  projectLifetime?: Record<string, LifetimeSpent>;
  /** Por día: respuestas y dólares. Se guardan las últimas semanas. */
  days: Record<string, { turns: number; cost: number }>;
  /** Proyectos detenidos porque se agotó el cupo; `authorized`: sigue solo cuando vuelva. */
  paused: Record<string, QuotaStop & { authorized: boolean; share: boolean }>;
  /** Lo que pagas al mes por tu plan, en dólares (para compararlo con lo que costaría por API). */
  plan: number;
  setPlan: (usd: number) => void;
  authorize: (path: string, share: boolean) => void;
  unpause: (path: string) => void;
  take: (path: string, line: Record<string, unknown>) => void;
  forget: (path: string) => void;
  /** Última vez que se leyeron los registros de Claude Code para recuperar el consumo anterior (P038, punto 3). */
  pasadoRevisado?: number;
  /** Mezcla lo recuperado de los registros (por proyecto y en total) con lo que ya se llevaba: el mayor de cada campo. */
  fijarConsumoPasado: (porProyecto: Record<string, LifetimeSpent>, total: LifetimeSpent) => void;
}

export const useClaude = create<State>()(
  persist(
    (set) => ({
      limits: null,
      models: [],
      spent: {},
      lifetime: undefined,
      projectLifetime: {},
      days: {},
      paused: {},
      plan: DEFAULT_PLAN,
      setPlan: (plan) => set({ plan: Math.max(0, Math.min(1000, plan)) }),
      authorize: (path, share) => set((s) => (s.paused[path] ? { paused: { ...s.paused, [path]: { ...s.paused[path]!, authorized: true, share } } } : s)),
      unpause: (path) =>
        set((s) => {
          const paused = { ...s.paused };
          delete paused[path];
          return { paused };
        }),
      take: (path, line) => {
        if (line.type === 'rate_limit_event') {
          const stop = rejectedBy(line.rate_limit_info, Date.now());
          if (stop) rejected.set(path, stop);
          set((s) => {
            const newLimits = mergeLimits(s.limits, line.rate_limit_info, Date.now());
            if (newLimits) {
              const now = Date.now();
              const w = current(newLimits.fiveHour, now) ?? current(newLimits.week, now);
              if (w) quotaManager.recordClaudePercent(w.percent, w.resetsAt);
            }
            return { limits: newLimits };
          });
        }
        else if (line.type === 'control_response') {
          const models = modelsFrom((line.response as { response?: { models?: unknown } } | undefined)?.response?.models);
          if (models.length) set({ models });
        } else if (line.type === 'result') {
          set((s) => {
            // ¿Se detuvo por el cupo? Si terminó bien, no queda nada pendiente.
            const stop = quotaStop(line, rejected.get(path) ?? null, s.limits, Date.now());
            rejected.delete(path);
            const paused = { ...s.paused };
            if (stop) {
              paused[path] = { ...stop, authorized: false, share: false };
              // El SMO también lo sabe: Claude no cuenta como disponible hasta esa hora (con la cuenta que se agotó; spec 002, D).
              quotaManager.markExhausted(cupoKey('anthropic', cuentaDe(useSettings.getState().cuentaAgente, 'claude')), stop.resetsAt * 1000);
            } else delete paused[path];
            return { paused };
          });
          set((s) => {
            const before = s.spent[path] ?? noSpent;
            const after = addResult(before, line);
            // Compatibilidad: las instalaciones anteriores no tenían este acumulador.
            // Se inicia con todos los chats guardados y, desde aquí, ya no depende de ellos.
            const lifetime = addLifetimeSpent(s.lifetime ?? totalSpent(s.spent), before, after);
            const key = dayKey(new Date());
            const day = s.days[key] ?? { turns: 0, cost: 0 };
            const days = { ...s.days, [key]: { turns: day.turns + 1, cost: day.cost + after.cost - before.cost } };
            const projectLifetime = addProjectSpent(s.projectLifetime ?? {}, path, before, after);
            return { spent: { ...s.spent, [path]: after }, lifetime, projectLifetime, days: Object.fromEntries(Object.entries(days).sort().slice(-60)) };
          });
        }
      },
      fijarConsumoPasado: (porProyecto, total) =>
        set((s) => {
          const antes = s.lifetime ?? totalSpent(s.spent);
          return {
            projectLifetime: mezclarConsumo(s.projectLifetime ?? {}, porProyecto),
            lifetime: mezclarConsumo({ t: antes }, { t: total }).t!,
            pasadoRevisado: Date.now(),
          };
        }),
      forget: (path) =>
        set((s) => {
          const spent = { ...s.spent };
          delete spent[path];
          return { spent };
        }),
    }),
    { name: 'pyrohorns-claude', storage: persistStorage, version: 1 },
  ),
);
