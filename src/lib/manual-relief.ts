/**
 * Lógica pura del botón flotante de salto/relevo manual de agente (R1–R5).
 * Reutiliza las reglas de `src/lib/smo/agent-relief.ts` (máximo 3 saltos, sin perder información).
 */
import type { WorkshopAgent } from '../store/agent';
import {
  chooseRelief,
  handoffMessage,
  MAX_RELIEF_HOPS,
  type ReliefPick,
  type ReliefProbe,
  type TurnWork,
} from './smo/agent-relief';

export interface ManualReliefState {
  /** Si el agente actual sigue ejecutando su turno. */
  busy: boolean;
  /** Cuántos saltos ya tuvo este pedido. */
  hops: number;
  /** Si el turno actual chocó con un límite (cupo, crédito o peticiones) o terminó esperando relevo. */
  limitHit: boolean;
}

export interface ManualReliefAvailability {
  available: boolean;
  reason?: string;
}

/**
 * R1 y R5: el botón existe siempre (también mientras el agente trabaja), pero solo dispara el salto
 * cuando no se superó el máximo de 3 saltos y el agente llegó a su límite o terminó su turno listo para relevo.
 */
export function canTriggerManualRelief(state: ManualReliefState): ManualReliefAvailability {
  if (state.hops >= MAX_RELIEF_HOPS) {
    return {
      available: false,
      reason: `Ya se alcanzó el máximo de ${MAX_RELIEF_HOPS} saltos para este pedido.`,
    };
  }
  if (state.busy && !state.limitHit) {
    return {
      available: false,
      reason: 'El agente actual sigue trabajando; espera a que termine su turno o llegue a su límite.',
    };
  }
  if (!state.limitHit) {
    return {
      available: false,
      reason: 'El salto estará disponible cuando el agente llegue a su límite o termine su turno.',
    };
  }
  return { available: true };
}

/** R2: elige automáticamente el siguiente agente listo, sin repetir los que ya chocaron con este pedido. */
export function pickManualRelief(
  order: readonly WorkshopAgent[],
  exclude: readonly WorkshopAgent[],
  probe: (agent: WorkshopAgent) => Promise<ReliefProbe>,
): Promise<ReliefPick> {
  return chooseRelief(order, exclude, probe);
}

/** R3: prepara el mensaje de traspaso sin pérdida de información (pedido pendiente + trabajo previo). */
export function buildManualHandoff(input: {
  from: string;
  request: string;
  work: TurnWork;
  project?: string;
}): string {
  return handoffMessage({
    limited: [input.from],
    request: input.request,
    work: input.work,
    project: input.project,
  });
}
