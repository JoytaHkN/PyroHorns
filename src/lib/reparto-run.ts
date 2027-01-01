/**
 * P071: resuelve «actividad → modelo de OpenCode» en caliente, leyendo los modelos vivos de la cuenta (`useLocalAgents`) y el criterio
 * guardado (`settings`). Lo usan el Taller (por fase del Método) y el chat. La parte pura (qué modelo para qué actividad) está en
 * `smo/reparto.ts`; aquí solo se junta con el estado.
 */
import { modoPresupuestoAhora, planAgotadoAhora, refrescarUsoGo } from '@/lib/opencode-uso';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { useCatastro, type ClaseModelo } from '@/store/catastro';
import { esPago, FASE_A_ACTIVIDAD, MODO_A_ACTIVIDAD, modeloDeActividad, modeloGoDeFuncion, modeloPagoDeActividad, type Funcion } from './smo/reparto';
import type { AgentModelEntry } from './local-agents';

/** Una referencia de OpenCode lista para `runOpenCodeTurn`. */
export interface RefOpenCode {
  runtime: 'opencode';
  provider: string;
  model: string;
}

const refDe = (m: AgentModelEntry | undefined): RefOpenCode | null =>
  m?.providerId && m.modelId ? { runtime: 'opencode', provider: m.providerId, model: m.modelId } : null;

/**
 * El modelo de OpenCode para una actividad, según el criterio guardado. `preferirGratis` (p. ej. tras quedarse sin saldo del plan Go)
 * fuerza el gratis. Devuelve null si no hay modelos de OpenCode o el criterio es «manual» sin elección para esa actividad.
 */
export function refParaActividad(actividadId: string, preferirGratis = false): RefOpenCode | null {
  const models = useLocalAgents.getState().openCode;
  if (!models.length) return null;
  const s = useSettings.getState();
  // Presupuesto Go por ventanas (5 h/semanal/mensual): ahorro/ahorro fuerte/solo gratis según lo último leído.
  refrescarUsoGo();
  const modo = modoPresupuestoAhora();
  const id = modeloDeActividad(models, actividadId, s.repartoCriterio, s.repartoManual, preferirGratis || planAgotadoAhora() || modo === 'solo-gratis', modo);
  return refDe(models.find((m) => m.id === id));
}

/** El modelo del Taller según la fase del Método (decisión 4 de P071). Sin fase (chat normal), usa «desarrollo». */
export const refParaFase = (fase: string | undefined, preferirGratis = false): RefOpenCode | null =>
  refParaActividad(FASE_A_ACTIVIDAD[fase ?? ''] ?? 'desarrollo', preferirGratis);

/** P077: el mejor modelo Go de pago para la fase actual, ignorando si el modelo manual/gratis llegó al límite gratuito. */
export function refPagoGoParaFase(fase: string | undefined): { id: string; name: string; ref: RefOpenCode } | null {
  const actividad = FASE_A_ACTIVIDAD[fase ?? ''] ?? 'desarrollo';
  const model = modeloPagoDeActividad(useLocalAgents.getState().openCode, actividad);
  const ref = refDe(model ?? undefined);
  return model && ref && esPago(model) ? { id: model.id, name: model.name, ref } : null;
}

/** Alternativa Go únicamente para el error explícito de cuota gratis; no transforma errores de saldo/red. */
export const refGoTrasLimiteGratis = (e: unknown, fase: string | undefined) =>
  (limiteUsoGratisOpenCode(e) ? refPagoGoParaFase(fase) : null);

/** El modelo del chat general según su modo. */
export const refParaModo = (modo: string, preferirGratis = false): RefOpenCode | null =>
  refParaActividad(MODO_A_ACTIVIDAD[modo] ?? 'investigacion', preferirGratis);

/**
 * El id del catálogo (`opencode-local:…`) que el chat general debe usar en este modo según el reparto, o null si no aplica (sin
 * modelos de OpenCode o criterio «manual», donde manda lo que el usuario eligió). Lo usa `currentAgent` cuando el chat ya va por
 * OpenCode y no hay un modelo fijado a mano, así el chat general reparte igual que el Taller por fase (P071, decisión del 2026-12-31).
 */
export function idRepartoPorModo(modo: string): string | null {
  const models = useLocalAgents.getState().openCode;
  if (!models.length) return null;
  const s = useSettings.getState();
  if (s.repartoCriterio === 'manual') return null;
  refrescarUsoGo();
  const presupuesto = modoPresupuestoAhora();
  return modeloDeActividad(models, MODO_A_ACTIVIDAD[modo] ?? 'investigacion', s.repartoCriterio, s.repartoManual, presupuesto === 'solo-gratis', presupuesto);
}

/**
 * P071 (parte 2): el modelo de pago de Go para una función de la app (Ubicar foto, Estudio, títulos…) y su clase para el catastro.
 * Estas funciones usan Go «como de pago» (no siguen el criterio general); si no hay plan/saldo, el gratis equivalente. Null si no hay
 * modelos de OpenCode (quien llama usa su modelo de siempre). El uso de Claude a mano (`funcionClaude`) lo deciden las funciones nuevas.
 */
export function modeloDeFuncion(funcion: Funcion): { id: string; clase: ClaseModelo } | null {
  const models = useLocalAgents.getState().openCode;
  if (models.length) refrescarUsoGo();
  const modo = modoPresupuestoAhora();
  const id = modeloGoDeFuncion(models, funcion, modo);
  if (!id) return null;
  const m = models.find((x) => x.id === id);
  return { id, clase: m && esPago(m) ? 'go' : 'gratis' };
}

/** Apunta en el catastro un uso de una función: con qué modelo (y su clase), cuántas letras entraron/salieron, el costo y si reintentó. */
export function apuntarCatastro(
  funcion: Funcion,
  modelId: string,
  datos: { letrasIn?: number; letrasOut?: number; usd?: number; reintento?: boolean } = {},
): void {
  const m = useLocalAgents.getState().openCode.find((x) => x.id === modelId);
  const clase: ClaseModelo = modelId.startsWith('claude-code:') ? 'claude' : m && esPago(m) ? 'go' : 'gratis';
  useCatastro.getState().registrar({ funcion, clase, modelId, ...datos });
}

/** ¿El error de OpenCode es por falta de saldo/crédito del plan de pago? (para bajar al gratis sin preguntar, P071 decisión 3). */
export function sinSaldoOpenCode(e: unknown): boolean {
  const t = (e instanceof Error ? e.message : String(e ?? '')).toLowerCase();
  return /insufficient|balance|out of credit|no credit|credits?\b|payment required|quota|402|billing|saldo|cr[eé]dito/.test(t);
}

/** Un modelo gratis quedó sin cuota, pero el workspace anuncia que tiene OpenCode Go. */
export function limiteUsoGratisOpenCode(e: unknown): boolean {
  const t = (e instanceof Error ? e.message : String(e ?? '')).toLowerCase();
  return /\bfree\s+usage\s+limit\b|\bfree\s+tier\b.{0,40}\b(?:limit|quota)\b/.test(t);
}
