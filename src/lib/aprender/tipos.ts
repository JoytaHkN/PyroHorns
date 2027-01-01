/**
 * «Aprender informática» (P103, pedido el 2026-12-26; ampliado en P095 con el método de SimuVeda): lecciones propias con un diagrama que se recorre paso a paso, un simulador para
 * probar con las manos, preguntas y una práctica en el Debian de la app. Inspirado en la forma de enseñar de sitios como Well-Kept
 * Secrets u OS Visualized, pero todo (textos, diagramas, simuladores) está hecho aquí: esos sitios no publican su código ni dan licencia.
 */

/** Un elemento del diagrama. `x` e `y` son el centro, en un lienzo de 320 × `alto` (190 por defecto). */
export interface DNode {
  id: string;
  label: string;
  icon: string;
  x: number;
  y: number;
  /** Texto chico bajo el nombre (un valor, un estado). Cada paso lo puede cambiar. */
  sub?: string;
  /** Lo que se explica al tocarlo. */
  info?: string;
}

export interface DLink {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

/** Algo que viaja de un elemento a otro durante un paso (un paquete, una clave, un dato). */
export interface Flow {
  from: string;
  to: string;
  label?: string;
  tone?: 'ok' | 'bad' | 'info' | 'secret';
}

export interface VStep {
  /** El texto del paso (admite **negritas** y `código`). */
  text: string;
  /** Elementos resaltados. */
  focus?: string[];
  /** Elementos que aún no aparecen (o ya no). */
  hide?: string[];
  /** Lo que viaja en este paso, en orden. */
  flow?: Flow[];
  /** Cambios del texto chico de los elementos en este paso. */
  state?: Record<string, string>;
}

export interface Quiz {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

/** Práctica en la terminal de Debian. */
export interface Practice {
  goal: string;
  /** Órdenes de bash (se envían a la terminal desde el bloque). */
  script: string;
  question: string;
  answer: string;
}

export type WidgetId =
  | 'caesar'
  | 'hash'
  | 'dh'
  | 'rsa'
  | 'password'
  | 'binary'
  | 'scheduler'
  | 'paging'
  | 'race'
  | 'subnet'
  | 'tokens'
  | 'temperature'
  | 'similarity'
  | 'cache'
  | 'ring'
  | 'bucket'
  | 'percentiles'
  | 'capacity'
  | 'replacement';

export interface VLesson {
  id: string;
  title: string;
  /** Una línea: de qué se trata. */
  summary: string;
  nodes: DNode[];
  links: DLink[];
  steps: VStep[];
  /** Alto del lienzo (por defecto 190). */
  height?: number;
  widget?: WidgetId;
  /**
   * El método de SimuVeda (P095): «predice, prueba, explica». Una pregunta ANTES de usar el simulador (no cuenta en el repaso);
   * la respuesta explica qué se debía ver.
   */
  predice?: Quiz;
  /** «Prueba esto»: retos cortos para el simulador (solo con `widget`). */
  prueba?: string[];
  /** «En pocas palabras»: qué es, por qué importa y qué cuesta (el resumen de tres líneas de SimuVeda). */
  breve?: Breve;
  quiz?: Quiz[];
  practice?: Practice;
}

/** El resumen de una lección en tres líneas: qué, por qué y el compromiso (lo que se paga a cambio). */
export interface Breve {
  que: string;
  porque: string;
  compromiso: string;
}

export interface Course {
  id: string;
  title: string;
  emoji: string;
  subtitle: string;
  /** La web original que acompaña al curso (ver `webs.ts`). */
  web: string;
  /** Asignaturas de la malla de Ciberseguridad donde sirve. */
  subjects: string[];
  lessons: VLesson[];
}

export const CANVAS_W = 320;
export const CANVAS_H = 190;
