/**
 * Orden automático de modelos y agentes por capacidad y luego disponibilidad (R9).
 * Criterio de capacidad: programación, razonamiento y uso de herramientas.
 */

export interface CapabilityScores {
  /** Capacidad para programación (0..100). */
  coding: number;
  /** Capacidad para razonamiento (0..100). */
  reasoning: number;
  /** Capacidad para uso de herramientas (0..100). */
  tools: number;
}

export interface AutoModelCandidate {
  id: string;
  label: string;
  provider: string;
  /** Si el modelo/agente está disponible (cupo renovado y listo). */
  available: boolean;
  /** Puntuaciones de capacidad. */
  scores: CapabilityScores;
}

export type SelectionMode = 'auto' | 'manual' | 'hybrid';

export const SELECTION_MODE_OPTIONS: { id: SelectionMode; label: string; hint: string }[] = [
  { id: 'auto', label: 'Automáticamente según la dificultad de cada tarea', hint: 'Prioriza capacidad y luego disponibilidad.' },
  { id: 'manual', label: 'Manualmente, seleccionando cada agente', hint: 'Tú eliges el agente y modelo en cada paso.' },
  { id: 'hybrid', label: 'Híbrido: automático con posibilidad de intervención', hint: 'Propone el mejor y te deja cambiarlo.' },
];

export const SELECTOR_PROVIDERS: { id: string; label: string; freeTier: boolean }[] = [
  { id: 'openrouter', label: 'OpenRouter', freeTier: true },
  { id: 'opencode', label: 'OpenCode Zen', freeTier: true },
  { id: 'ollama', label: 'Ollama', freeTier: true },
  { id: 'nvidia', label: 'NVIDIA', freeTier: true },
  { id: 'google', label: 'Google (Gemini)', freeTier: true },
];

/** Puntuación compuesta de capacidad (media ponderada de programación, razonamiento y herramientas). */
export function capabilityScore(s: CapabilityScores): number {
  return Math.round((s.coding * 0.4 + s.reasoning * 0.35 + s.tools * 0.25) * 100) / 100;
}

/** R9: ordena primero por capacidad (programación, razonamiento y herramientas) y después por disponibilidad. */
export function sortModelsByCapability(candidates: readonly AutoModelCandidate[]): AutoModelCandidate[] {
  return [...candidates].sort((a, b) => {
    const diff = capabilityScore(b.scores) - capabilityScore(a.scores);
    if (diff !== 0) return diff;
    if (a.available !== b.available) return a.available ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
}

/** Devuelve el mejor candidato disponible siguiendo el orden de capacidad. */
export function pickBestAvailableModel(candidates: readonly AutoModelCandidate[]): AutoModelCandidate | null {
  return sortModelsByCapability(candidates).find((c) => c.available) ?? null;
}
