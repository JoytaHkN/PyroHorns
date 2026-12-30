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
  { id: 'auto', label: 'Automáticamente según la dificultad de cada tarea', hint: 'Sube por niveles: propios, gratis y, solo con tu permiso, de pago.' },
  { id: 'manual', label: 'Manualmente, seleccionando cada agente', hint: 'Se usa solo el que elijas; nada cambia por su cuenta.' },
  { id: 'hybrid', label: 'Híbrido: automático con posibilidad de intervención', hint: 'Propone el más capaz de cualquier nivel; el de pago te pide permiso.' },
];

/** Cómo cada modo del selector manda en el orquestador (P014, aprobado en P038). */
export const ESTRATEGIA_DEL_MODO: Record<SelectionMode, 'local_first' | 'capability_first' | 'manual'> = {
  auto: 'local_first',
  hybrid: 'capability_first',
  manual: 'manual',
};

/**
 * Lo que el selector cambia en el orquestador: la estrategia y los proveedores apagados. Los proveedores que no están en el
 * selector conservan lo que tenían.
 */
export function smoDesdeSelector(
  sel: { mode: SelectionMode; providers: readonly string[] },
  disabledAntes: readonly string[],
): { strategy: 'local_first' | 'capability_first' | 'manual'; disabledProviders: string[] } {
  const delSelector = new Set(SELECTOR_PROVIDERS.map((p) => p.id));
  const fuera = SELECTOR_PROVIDERS.map((p) => p.id).filter((id) => !sel.providers.includes(id));
  return {
    strategy: ESTRATEGIA_DEL_MODO[sel.mode] ?? 'local_first',
    disabledProviders: [...disabledAntes.filter((id) => !delSelector.has(id)), ...fuera],
  };
}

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
