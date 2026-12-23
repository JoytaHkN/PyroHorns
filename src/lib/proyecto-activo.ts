/**
 * Proyecto activo del Taller: el abierto más recientemente (Taller → tocar un proyecto llama a
 * `useSettings.openedProject(path)`, que lo pone primero en `workshopRecent`). Solo lee el estado; sin efectos.
 * Lo usan Explorar (herramientas que piden un proyecto: MCP, proveedores de OpenCode, archivos, conversaciones…)
 * y otras pantallas que necesitan saber en qué repo se trabaja.
 */
import { useSettings } from '@/store/settings';

export type ActiveProject = { path: string; name: string };

/** Nombre visible del proyecto: la última parte de la ruta (igual que en la lista del Taller). */
export const projectName = (path: string): string => path.split('/').filter(Boolean).pop() ?? path;

/** Puro: del historial de proyectos abiertos (el más reciente primero) saca el activo; null si no hay ninguno válido. */
export function projectFromRecent(recent: readonly string[] | undefined | null): ActiveProject | null {
  const path = (recent ?? []).find((p) => typeof p === 'string' && p.trim().length > 0 && projectName(p).length > 0);
  return path ? { path, name: projectName(path) } : null;
}

/** Proyecto del Taller usado más recientemente, o null si todavía no se abrió ninguno. */
export function activeProject(): ActiveProject | null {
  return projectFromRecent(useSettings.getState().workshopRecent);
}
