/**
 * Contexto de proyecto compartido por las herramientas del Taller (Terminal, Habilidades, Proveedores de OpenCode, Agentes del
 * Taller, Metodología, Servidores MCP, Archivos y Conversaciones). Puro: decide qué proyecto se usa y cómo se abre la terminal en
 * él; las pantallas solo lo muestran. La clave de sesión de cada agente sigue siendo la del Taller (`taller:${path}`): aquí no se toca.
 */
import { projectFromRecent, projectName, type ActiveProject } from './proyecto-activo';
import { sessionName } from './workshop';

export type ProjectSource = 'ruta' | 'activo';

export interface ResolvedProject {
  project: ActiveProject | null;
  /** «ruta»: vino en la dirección (desde el Taller); «activo»: el último abierto en el Taller, como respaldo. */
  source: ProjectSource | null;
}

const clean = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * El proyecto de una pantalla: el que trae la dirección (`path`, `name`) o, si no trae ninguno, el activo del Taller.
 * `none` (p. ej. `proyecto=ninguno`) pide expresamente trabajar sin proyecto.
 */
export function resolveProject(params: { path?: unknown; name?: unknown }, recent: readonly string[] | null | undefined, none = false): ResolvedProject {
  const path = clean(params.path);
  if (path) return { project: { path, name: clean(params.name) || projectName(path) }, source: 'ruta' };
  if (none) return { project: null, source: null };
  const active = projectFromRecent(recent);
  return active ? { project: active, source: 'activo' } : { project: null, source: null };
}

/** Proyectos para «Elegir/Cambiar proyecto»: los abiertos hace poco, sin repetir, el actual primero y como mucho `max`. */
export function projectChoices(recent: readonly string[] | null | undefined, current?: string | null, max = 6): ActiveProject[] {
  const seen = new Set<string>();
  const out: ActiveProject[] = [];
  for (const p of [...(current ? [current] : []), ...(recent ?? [])]) {
    const path = clean(p);
    if (!path || seen.has(path) || !projectName(path)) continue;
    seen.add(path);
    out.push({ path, name: projectName(path) });
    if (out.length >= max) break;
  }
  return out;
}

/** Comillas simples para el shell de Debian. */
export const shellQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Terminal de un proyecto: una sesión propia (no la del agente, donde puede estar corriendo Claude Code) que empieza en su
 * carpeta. `session` es lo que va en la dirección `/terminal/debian?session=…` (la clave nativa es `debian#${session}`).
 */
export function projectShell(path: string): { session: string; cd: string } {
  return { session: `sh-${sessionName(path)}`, cd: `cd ${shellQuote(path)}` };
}

export type TerminalTarget =
  | { kind: 'general' }
  /** Sesión que ya trae la dirección (la del agente de un proyecto, la de GitHub…); puede llevar su proyecto para mostrarlo. */
  | { kind: 'session'; session: string; project: ActiveProject | null }
  | { kind: 'project'; project: ActiveProject };

/**
 * Qué sesión abre la terminal. Con `session` en la dirección se respeta (es la del Taller); con proyecto (de la dirección o el
 * activo), la de ese proyecto; si se pidió «sin proyecto», la general de siempre, con pestañas.
 */
export function terminalTarget(params: { session?: unknown; path?: unknown; name?: unknown; proyecto?: unknown }, recent: readonly string[] | null | undefined): TerminalTarget {
  const session = clean(params.session).replace(/#/g, '');
  const none = clean(params.proyecto) === 'ninguno';
  const { project } = resolveProject(params, recent, none || !!session);
  if (session) return { kind: 'session', session, project };
  return project ? { kind: 'project', project } : { kind: 'general' };
}

/** La clave nativa de la sesión (la que entiende `TerminalView`/`terminalQueue`). */
export function terminalSessionKey(t: TerminalTarget): string {
  if (t.kind === 'general') return 'debian';
  if (t.kind === 'session') return `debian#${t.session}`;
  return `debian#${projectShell(t.project.path).session}`;
}

/**
 * Se escribe el `cd` una sola vez por sesión (y otra vez tras «Reiniciar»): así no se teclea sobre un programa que ya esté
 * corriendo en esa terminal. Devuelve la orden que hay que encolar, o null si ya se hizo.
 */
export function cdOnce(done: Set<string>, t: TerminalTarget): string | null {
  if (t.kind !== 'project') return null;
  const key = terminalSessionKey(t);
  if (done.has(key)) return null;
  done.add(key);
  return `${projectShell(t.project.path).cd}\r`;
}
