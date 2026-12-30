import type { IconName } from '@/components/icons';
import { areaPorId, mejorDisponible, type AreaId } from '@/lib/mejores-modelos';
import { modelById, type LocalModel } from './models';

export type ModeId =
  | 'general'
  | 'plan'
  | 'build'
  | 'code'
  | 'debug'
  | 'research'
  | 'fun'
  | 'automation'
  | 'red'
  | 'blue';

export interface Mode {
  id: ModeId;
  label: string;
  icon: IconName;
  hint: string;
  /** Modelo preferido del modo (PLAN, sección 3): el primero que se prueba. */
  modelId: string;
  /** Área de la que sale el modelo si el preferido no cabe en el equipo o no está descargado (P036). */
  area: AreaId;
}

export const MODES: Mode[] = [
  { id: 'general', label: 'General', icon: 'chat', hint: 'Conversación libre', modelId: 'lfm3-1.7b', area: 'conversar' },
  { id: 'plan', label: 'Planificación', icon: 'tasks', hint: 'Divide objetivos en pasos', modelId: 'lfm3-1.7b', area: 'conversar' },
  { id: 'build', label: 'Construcción', icon: 'box', hint: 'Arma proyectos completos', modelId: 'qwen3-1.7b', area: 'programar' },
  // Elegido por el usuario el 2026-12-08 tras medir sus modelos como agente: 7 de 8 y 4 s por orden (Qwen3 normal, 5 de 8).
  { id: 'code', label: 'Programación', icon: 'term', hint: 'Escribe y explica código', modelId: 'qwen3-1.7b-libre', area: 'programar' },
  { id: 'debug', label: 'Depuración', icon: 'search', hint: 'Encuentra y corrige errores', modelId: 'qwen3-1.7b', area: 'programar' },
  { id: 'research', label: 'Investigación', icon: 'folder', hint: 'Analiza fuentes y resume', modelId: 'lfm3-1.7b', area: 'conversar' },
  { id: 'fun', label: 'Diversión', icon: 'spark', hint: 'Juegos, historias, ideas', modelId: 'lfm3-1.7b', area: 'conversar' },
  { id: 'automation', label: 'Automatización', icon: 'sliders', hint: 'Tareas y scripts repetibles', modelId: 'lfm3-1.7b', area: 'conversar' },
  { id: 'red', label: 'Red Cyber', icon: 'chip', hint: 'Ofensiva autorizada (pentest, CTF)', modelId: 'cybersecqwen-4b', area: 'ciber' },
  { id: 'blue', label: 'Blue Cyber', icon: 'gear', hint: 'Defensa, hardening, detección', modelId: 'cybersecqwen-4b', area: 'ciber' },
];

export function modeById(id: ModeId): Mode {
  return MODES.find((m) => m.id === id) ?? MODES[0]!;
}

/**
 * El modo elige el modelo (D1): su preferido si cabe en el equipo y está descargado; si no, el mejor de su área que sí (P036).
 * Sin datos del equipo (escritorio, pruebas) es siempre el preferido.
 */
export function modelForMode(id: ModeId): LocalModel {
  const mode = modeById(id);
  const area = areaPorId(mode.area);
  const candidatos = [mode.modelId, ...area.candidatos.filter((c) => c !== mode.modelId)];
  return modelById(mejorDisponible(area, undefined, candidatos) ?? mode.modelId);
}
