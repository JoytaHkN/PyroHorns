/**
 * P097: la pestaña «Proyectos» junta dos clases de proyecto, cada una en su sección: los del chat (conversaciones agrupadas por tema) y
 * los del Taller (carpetas de código con su agente). Aquí, sin pantalla, se arma lo que se muestra y cuál es el más reciente.
 */
export type TipoProyecto = 'chat' | 'taller';

export interface ProyectoVista {
  tipo: TipoProyecto;
  /** Chat: el id del proyecto. Taller: la ruta de la carpeta. */
  id: string;
  nombre: string;
  conversaciones: number;
  ultimaTitulo: string | null;
  ultimaAt: number | null;
  /** Taller: dónde está la carpeta (ruta) y, si otro proyecto se llama igual, de cuál se trata. */
  ruta?: string;
  lugar?: string | null;
}

interface ConvChat {
  projectId?: string | null;
  title: string;
  updatedAt: number;
  messages: unknown[];
}
interface ConvTaller {
  path: string;
  title: string;
  updatedAt: number;
  archived?: boolean;
}

const masNueva = <C extends { updatedAt: number }>(lista: C[]): C | null => lista.reduce<C | null>((m, c) => (!m || c.updatedAt > m.updatedAt ? c : m), null);

/** Los del chat: por lo último que se habló en cada uno (los que no tienen conversaciones, al final y en su orden). */
export function proyectosDeChat(projects: { id: string; name: string }[], convs: ConvChat[]): ProyectoVista[] {
  return projects
    .map((p): ProyectoVista => {
      const propias = convs.filter((c) => c.projectId === p.id && c.messages.length > 0);
      const u = masNueva(propias);
      return { tipo: 'chat', id: p.id, nombre: p.name, conversaciones: propias.length, ultimaTitulo: u?.title ?? null, ultimaAt: u?.updatedAt ?? null };
    })
    .sort((a, b) => (b.ultimaAt ?? -1) - (a.ultimaAt ?? -1));
}

/** Dónde vive una carpeta, en palabras: dentro de Linux (/workspace) o en el almacenamiento del teléfono. */
export const lugarDe = (path: string): string => (path.startsWith('/sdcard') || path.startsWith('/storage') ? 'En el teléfono' : path.startsWith('/workspace') ? 'En Linux (Debian)' : 'Otra carpeta');

/** Los del Taller, en el orden en que se abrieron por última vez (`recientes`, el más reciente primero). */
export function proyectosDeTaller(carpetas: { name: string; path: string }[], recientes: string[], convs: ConvTaller[]): ProyectoVista[] {
  const rango = (path: string) => {
    const i = recientes.indexOf(path);
    return i < 0 ? recientes.length : i;
  };
  return carpetas
    .map((c): ProyectoVista => {
      const propias = convs.filter((x) => x.path === c.path && !x.archived);
      const u = masNueva(propias);
      const repetido = carpetas.some((o) => o.path !== c.path && o.name.toLowerCase() === c.name.toLowerCase());
      return { tipo: 'taller', id: c.path, nombre: c.name, conversaciones: propias.length, ultimaTitulo: u?.title ?? null, ultimaAt: u?.updatedAt ?? null, ruta: c.path, lugar: repetido ? lugarDe(c.path) : null };
    })
    .sort((a, b) => rango(a.id) - rango(b.id));
}

/** «Seguir en»: el que tiene la conversación más reciente de los dos tipos; si ninguno tiene, ninguno. */
export function elMasReciente(...listas: ProyectoVista[][]): ProyectoVista | null {
  let mejor: ProyectoVista | null = null;
  for (const p of listas.flat()) if (p.ultimaAt !== null && (!mejor || p.ultimaAt > (mejor.ultimaAt ?? 0))) mejor = p;
  return mejor;
}
