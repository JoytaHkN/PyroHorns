/**
 * P096: lo común de todos los videos didácticos de PyroHorns (lecciones de «Aprender informática», presentaciones de Cuadernos y repaso
 * de tarjetas de Ciberseguridad). Un video es un guion: una lista de escenas con su narración y su duración. Lo dibuja `pagina.ts`
 * (el mismo reproductor en la app y, cuadro a cuadro, en la grabación del .mp4). Puro: sin nada nativo, para poder probarlo.
 */

/** Cuántos caracteres por segundo lee la voz en español (≈ 150 palabras por minuto). */
export const CHARS_POR_SEGUNDO = 14;
/** Lo que dura como mínimo una escena y la pausa que se añade al terminar de hablar. */
export const MIN_ESCENA = 3.5;
export const PAUSA = 0.7;

export type Escena =
  | { kind: 'gancho'; pregunta: string; titulo: string; narracion: string; dur: number }
  | { kind: 'paso'; n: number; de: number; titular: string; texto: string; paso: number; narracion: string; dur: number }
  | { kind: 'resumen'; filas: { titulo: string; texto: string }[]; narracion: string; dur: number }
  | { kind: 'pregunta'; q: string; opciones: string[]; respuesta: number; porque: string; narracion: string; dur: number }
  /** Una diapositiva de un cuaderno: su título, sus puntos (que aparecen de a uno) y, si hay, su ilustración (`file://…`). */
  | { kind: 'diapositiva'; n: number; de: number; titulo: string; puntos: string[]; imagen?: string; narracion: string; dur: number }
  /** Una tarjeta de repaso: primero la pregunta, una pausa para pensar y luego la respuesta. */
  | { kind: 'tarjeta'; n: number; de: number; q: string; a: string; revela: number; narracion: string; despues: Despues; dur: number }
  /** P128: el cierre es un resumen de lo visto (sin invitación): `texto` es el título de lo visto y `puntos`, lo que se lleva. */
  | { kind: 'cierre'; texto: string; puntos?: string[]; narracion: string; dur: number };

/** Algo que se dice después del comienzo de la escena (la respuesta de una tarjeta, tras la pausa para pensar). */
export interface Despues {
  en: number;
  texto: string;
}

export interface Guion {
  escenas: Escena[];
  total: number;
  /** Lo que se ve arriba a la izquierda de cada escena (el curso, el cuaderno, la asignatura). */
  rotulo?: string;
  /** De dónde sale (se ve bajo el rótulo en la tarjeta de arriba); por defecto «PyroHorns». */
  fuente?: string;
}

/** Lo que dibuja el diagrama de una lección (nada para los videos que no llevan diagrama). */
export interface Diagrama {
  nodes: { id: string; icon: string; label: string; x: number; y: number; sub?: string }[];
  links: { from: string; to: string; label?: string; dashed?: boolean }[];
  steps: { hide?: string[]; focus?: string[]; flow?: { from: string; to: string; label?: string; tone?: string }[]; state?: Record<string, string> }[];
  height?: number;
}

/** Sin marcas de Markdown (lo que no se debe leer en voz alta ni poner en un subtítulo). */
export const limpiar = (t: string): string => t.replace(/\*\*|__|`|\*/g, '').replace(/\s+/g, ' ').trim();

/** Segundos que tarda la voz en leer un texto, más una pausa. */
export const duracion = (texto: string): number => Math.max(MIN_ESCENA, limpiar(texto).length / CHARS_POR_SEGUNDO + PAUSA);

export const sumar = (escenas: Escena[]): number => Math.round(escenas.reduce((s, e) => s + e.dur, 0) * 10) / 10;

/** Cuándo empieza cada escena, en segundos. */
export function inicios(g: Guion): number[] {
  let t = 0;
  return g.escenas.map((e) => {
    const at = t;
    t += e.dur;
    return at;
  });
}

/** El mismo guion con otras duraciones (las reales del audio): nunca más cortas que la lectura mínima. */
export function conDuraciones(g: Guion, durs: number[]): Guion {
  const escenas = g.escenas.map((e, i) => ({ ...e, dur: Math.max(MIN_ESCENA, durs[i] ?? e.dur) }) as Escena);
  return { ...g, escenas, total: sumar(escenas) };
}

/** Las duraciones multiplicadas por `k` (la voz del teléfono lee más lento o más rápido que la estimada); también cuándo se revela una tarjeta. */
export function escalarDuraciones(g: Guion, k: number): Guion {
  if (!(k > 0) || Math.abs(k - 1) < 0.01) return g;
  const escenas = g.escenas.map((e) => {
    const dur = Math.max(MIN_ESCENA, e.dur * k);
    return e.kind === 'tarjeta' ? { ...e, dur, revela: e.revela * k, despues: { ...e.despues, en: e.despues.en * k } } : { ...e, dur };
  }) as Escena[];
  return { ...g, escenas, total: sumar(escenas) };
}
