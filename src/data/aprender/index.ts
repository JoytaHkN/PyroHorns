/** Los cursos de «Aprender informática» (P103). Textos, diagramas y simuladores propios; las webs originales están en `webs.ts`. */
import type { Course, VLesson } from '@/lib/aprender/tipos';
import { ARQUITECTURA } from './arquitectura';
import { CRIPTO } from './cripto';
import { DISENO } from './diseno';
import { IA } from './ia';
import { REDES } from './redes';
import { SO } from './so';

export const COURSES: Course[] = [CRIPTO, SO, REDES, IA, DISENO, ARQUITECTURA];

export const courseById = (id: string): Course | undefined => COURSES.find((c) => c.id === id);

export function lessonById(courseId: string, lessonId: string): { course: Course; lesson: VLesson; index: number } | null {
  const course = courseById(courseId);
  const index = course?.lessons.findIndex((l) => l.id === lessonId) ?? -1;
  return course && index >= 0 ? { course, lesson: course.lessons[index]!, index } : null;
}

/** Cursos que sirven para una asignatura de la malla de Ciberseguridad. */
export const coursesForSubject = (subject: string): Course[] => COURSES.filter((c) => c.subjects.includes(subject));

/** Clave del progreso de una lección. */
export const lessonKey = (courseId: string, lessonId: string) => `${courseId}/${lessonId}`;
