/**
 * Salto manual de agente en el chat general (R1–R5 y R9).
 * El chat general no usa los proyectos del Taller: su «agente» es el modelo/entorno activo, que se elige en `AgentPicker`.
 * Al pulsar el botón se ordenan los candidatos por capacidad (programación, razonamiento, herramientas) y luego por
 * disponibilidad, se descartan los ya usados en este pedido y se toma el siguiente listo, hasta 3 saltos.
 */
import { canTriggerManualRelief, type ManualReliefAvailability, type ManualReliefState } from './manual-relief';
import { MAX_RELIEF_HOPS, type TurnWork } from './smo/agent-relief';
import { buildManualHandoff } from './manual-relief';
import { sortModelsByCapability, type AutoModelCandidate, type CapabilityScores } from './auto-model-selector';

export type ChatReliefCandidate = AutoModelCandidate;

/**
 * ¿El salto va a un modelo de la nube? Solo si el elegido está en la lista de modelos de nube. Mirar el proveedor no sirve: los
 * modelos locales de OpenCode llevan «opencode», que también es una empresa de nube (OpenCode Zen), y el chat los mandaba como nube a
 * otro modelo elegido por su cuenta.
 */
export const jumpIsCloud = (chosenId: string, cloudModels: readonly { id: string }[]): boolean => cloudModels.some((m) => m.id === chosenId);

/** Puntuación de capacidad a partir de las capacidades declaradas del modelo en el catálogo. */
export function chatCapabilityScores(model: {
  thinking?: boolean;
  tools?: boolean;
  defaultCtx?: number;
  role?: string;
}): CapabilityScores {
  const code = /code|coder|dev|flint|deepseek|qwen/i.test(model.role ?? '');
  return {
    coding: (code ? 80 : 60) + (model.tools ? 15 : 0) + (model.defaultCtx && model.defaultCtx >= 32768 ? 5 : 0),
    reasoning: (model.thinking ? 80 : 55) + (model.defaultCtx && model.defaultCtx >= 32768 ? 10 : 0),
    tools: model.tools ? 90 : 65,
  };
}

/** R1 y R5: igual que en el Taller, el salto solo se genera si el turno terminó o chocó con un límite y quedan saltos. */
export function canTriggerChatRelief(state: ManualReliefState & { hasRequest: boolean }): ManualReliefAvailability {
  if (!state.hasRequest) return { available: false, reason: 'Escribe un pedido antes de saltar de agente.' };
  return canTriggerManualRelief(state);
}

/**
 * R2 y R9: el siguiente agente listo, ordenado primero por capacidad y después por disponibilidad, sin repetir a los que ya
 * chocaron con este pedido. `hops` cuenta los saltos ya hechos (máximo 3).
 */
export function pickNextChatAgent(
  candidates: readonly ChatReliefCandidate[],
  exclude: readonly string[],
  hops: number,
): ManualReliefAvailability & { picked?: ChatReliefCandidate; skipped?: string[] } {
  if (hops >= MAX_RELIEF_HOPS) {
    return { available: false, reason: `Ya se alcanzó el máximo de ${MAX_RELIEF_HOPS} saltos para este pedido.` };
  }
  const tried = new Set(exclude);
  const ordered = sortModelsByCapability(candidates);
  const picked = ordered.find((c) => !tried.has(c.id) && c.available);
  if (!picked) return { available: false, reason: 'No hay otro agente listo para seguir con el pedido.' };
  return { available: true, picked, skipped: ordered.filter((c) => c.available && tried.has(c.id)).map((c) => c.id) };
}

/** R3: el traspaso del chat general lleva el pedido pendiente y lo que el agente anterior alcanzó a hacer. */
export function buildChatHandoff(input: { from: string; request: string; work: TurnWork }): string {
  return buildManualHandoff(input);
}
