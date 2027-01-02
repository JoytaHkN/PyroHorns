/**
 * El Taller en el computador (P101, fase 3): los proyectos viven en `~/PyroHorns/proyectos` y el agente es OpenCode (servidor local).
 * Sin Debian: listar, crear y clonar los hace el núcleo de escritorio (`opencode.rs`), sin shell.
 */
import { fsAsync, fsSync } from '@/desktop/fs/puente';
import { enPc, infoOpenCodePc } from '@/lib/opencode-pc';
import { cliInstalled } from '@pyrohorns/llama/src/terminal';
import type { Project } from '@/lib/find-projects';

/** ¿El Taller debe funcionar en modo computador? */
export const tallerEnPc = (): boolean => enPc();

/** Hay con qué trabajar en este computador: OpenCode, Claude Code o Codex instalados. */
export const tallerPcListo = (): boolean => infoOpenCodePc()?.installed === true || cliInstalled('claude') || cliInstalled('codex');

/** Los proyectos con git de la carpeta de proyectos. */
export function proyectosPc(): Project[] {
  try {
    return fsSync<{ name: string; path: string }[]>('proyectos_listar', {}).map((p) => ({ name: p.name, path: p.path }));
  } catch {
    return [];
  }
}

export const nuevoProyectoPc = (name: string): Promise<{ path: string }> => fsAsync('proyecto_nuevo', { name });
export const clonarProyectoPc = (url: string, name: string): Promise<{ path: string }> => fsAsync('proyecto_clonar', { url, name });
