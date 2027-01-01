/**
 * P096: el guion de un «video de la lección». Sale solo de lo que ya tiene cada lección (pasos del diagrama, «predice», «en pocas
 * palabras», repaso), sin modelo ni internet. Copia la técnica de los videos cortos que enganchan: un gancho (una pregunta), el mismo
 * sujeto al que cada paso le suma una capa con contador «n/N», subtítulos que se leen al ritmo de la voz, un «antes y después» y una
 * invitación final. Puro (sin nada nativo): lo dibuja `docs/videos-aprender` y, en la app, un reproductor o el grabador de video.
 */
import type { VLesson } from './tipos';

/** Cuántos caracteres por segundo lee la voz en español (≈ 150 palabras por minuto). */
export const CHARS_POR_SEGUNDO = 14;
/** Lo que dura como mínimo una escena y lo que se añade de pausa al terminar de hablar. */
export const MIN_ESCENA = 3.5;
export const PAUSA = 0.7;
/** Un video de lección se mantiene corto: pasado esto, los pasos se agrupan o se recorta el cierre. */
export const MAX_SEGUNDOS = 120;

export type Escena =
  | { kind: 'gancho'; pregunta: string; titulo: string; narracion: string; dur: number }
  | { kind: 'paso'; n: number; de: number; titular: string; texto: string; paso: number; narracion: string; dur: number }
  | { kind: 'resumen'; filas: { titulo: string; texto: string }[]; narracion: string; dur: number }
  | { kind: 'pregunta'; q: string; opciones: string[]; respuesta: number; porque: string; narracion: string; dur: number }
  | { kind: 'cierre'; texto: string; clave: string; narracion: string; dur: number };

/** Sin marcas de Markdown (lo que no se debe leer en voz alta ni poner en un subtítulo). */
export const limpiar = (t: string): string => t.replace(/\*\*|__|`|\*/g, '').replace(/\s+/g, ' ').trim();

/** El titular de un paso: lo primero que va en negrita, o sus primeras palabras. */
export const MAX_TITULAR = 34;
export function titular(texto: string): string {
  const negrita = /\*\*(.+?)\*\*/.exec(texto)?.[1];
  const base = negrita ? limpiar(negrita) : limpiar(texto).split(' ').slice(0, 4).join(' ');
  // Un titular largo no cabe en pantalla: se queda con las primeras palabras.
  return base.length <= MAX_TITULAR ? base : `${base.slice(0, MAX_TITULAR).replace(/\s+\S*$/, '')}…`;
}

/** Lo más largo que se lee de un paso: la primera idea. El resto de la explicación queda para la lección. */
export const MAX_CHARS_PASO = 150;

/** La primera idea de un paso: su primera frase, y si es muy larga, hasta la última coma que quepa. */
export function primeraIdea(texto: string): string {
  const t = limpiar(texto);
  const punto = /[.!?](\s|$)/.exec(t);
  const frase = punto ? t.slice(0, punto.index + 1) : t;
  if (frase.length <= MAX_CHARS_PASO) return frase;
  const coma = frase.slice(0, MAX_CHARS_PASO).lastIndexOf(',');
  return coma > 60 ? `${frase.slice(0, coma)}.` : `${frase.slice(0, MAX_CHARS_PASO).replace(/\s+\S*$/, '')}…`;
}

/** Segundos que tarda la voz en leer un texto, más una pausa. */
export const duracion = (texto: string): number => Math.max(MIN_ESCENA, limpiar(texto).length / CHARS_POR_SEGUNDO + PAUSA);

export interface Guion {
  escenas: Escena[];
  total: number;
}

export function guionDeVideo(lesson: VLesson, curso: string): Guion {
  const escenas: Escena[] = [];
  // Gancho: la pregunta de «predice» si la hay (así el final la contesta); si no, qué se va a aprender.
  const pregunta = lesson.predice?.q ?? `¿Y si en un minuto entendieras «${lesson.title}»?`;
  const gancho = `${limpiar(pregunta)} ${limpiar(lesson.summary)}`;
  escenas.push({ kind: 'gancho', pregunta: limpiar(pregunta), titulo: lesson.title, narracion: gancho, dur: duracion(gancho) });
  lesson.steps.forEach((s, i) => {
    const narracion = primeraIdea(s.text);
    escenas.push({ kind: 'paso', n: i + 1, de: lesson.steps.length, titular: titular(s.text), texto: narracion, paso: i, narracion, dur: duracion(narracion) });
  });
  if (lesson.breve) {
    const filas = [
      { titulo: 'Qué es', texto: limpiar(lesson.breve.que) },
      { titulo: 'Por qué importa', texto: limpiar(lesson.breve.porque) },
      { titulo: 'A cambio de…', texto: limpiar(lesson.breve.compromiso) },
    ];
    const narracion = `En pocas palabras. ${filas.map((f) => `${f.titulo}: ${f.texto}`).join(' ')}`;
    escenas.push({ kind: 'resumen', filas, narracion, dur: duracion(narracion) });
  }
  // El final contesta la pregunta del gancho («predice») o, si no la había, comprueba con la primera del repaso.
  const q = lesson.predice ?? lesson.quiz?.[0];
  if (q) {
    const narracion = `Ahora tú. ${limpiar(q.q)} La respuesta: ${limpiar(q.options[q.answer] ?? '')}. ${limpiar(q.why)}`;
    escenas.push({ kind: 'pregunta', q: limpiar(q.q), opciones: q.options.map(limpiar), respuesta: q.answer, porque: limpiar(q.why), narracion, dur: duracion(narracion) });
  }
  const clave = lesson.widget ? 'simulador' : lesson.practice ? 'práctica' : 'repaso';
  const cierre = `Pruébalo tú en la lección: ${lesson.widget ? 'el simulador' : lesson.practice ? 'la práctica en la terminal' : 'el repaso'}.`;
  escenas.push({ kind: 'cierre', texto: `${curso} · ${lesson.title}`, clave, narracion: cierre, dur: duracion(cierre) });
  const total = Math.round(escenas.reduce((s, e) => s + e.dur, 0) * 10) / 10;
  return { escenas, total };
}

/** Cuándo empieza cada escena, en segundos. */
export function inicios(g: Guion): number[] {
  let t = 0;
  return g.escenas.map((e) => {
    const at = t;
    t += e.dur;
    return at;
  });
}
