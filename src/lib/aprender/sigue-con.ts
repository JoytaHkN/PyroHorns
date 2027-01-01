/** P097: «Sigue con»: qué lección toca después (puro, sin pantalla). */
export interface CursoMin {
  id: string;
  title: string;
  lessons: { id: string; title: string }[];
}

export interface SigueCon {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  /** Posición de la lección en su curso (desde 1) y cuántas tiene. */
  numero: number;
  de: number;
  /** Las que ya están hechas en ese curso. */
  hechas: number;
}

/**
 * La primera sin hacer desde la última que abriste (incluida ella si no la terminaste); si ya no quedan más adelante en ese curso,
 * la primera sin hacer del curso; si el curso está completo, la primera sin hacer de cualquier curso. Sin nada abierto, el primer curso.
 * `null` cuando todo está hecho.
 */
export function sigueCon(cursos: readonly CursoMin[], hecha: (courseId: string, lessonId: string) => boolean, ultima: string | null): SigueCon | null {
  const armar = (c: CursoMin, i: number): SigueCon => ({
    courseId: c.id,
    courseTitle: c.title,
    lessonId: c.lessons[i]!.id,
    lessonTitle: c.lessons[i]!.title,
    numero: i + 1,
    de: c.lessons.length,
    hechas: c.lessons.filter((l) => hecha(c.id, l.id)).length,
  });
  const primeraSinHacer = (c: CursoMin, desde = 0): number => c.lessons.findIndex((l, i) => i >= desde && !hecha(c.id, l.id));
  const [cid, lid] = (ultima ?? '').split('/');
  const actual = cursos.find((c) => c.id === cid);
  if (actual) {
    const i = actual.lessons.findIndex((l) => l.id === lid);
    const despues = primeraSinHacer(actual, Math.max(0, i));
    if (despues >= 0) return armar(actual, despues);
    const cualquiera = primeraSinHacer(actual);
    if (cualquiera >= 0) return armar(actual, cualquiera);
  }
  for (const c of cursos) {
    const i = primeraSinHacer(c);
    if (i >= 0) return armar(c, i);
  }
  return null;
}
