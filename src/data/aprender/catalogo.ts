/**
 * Lo mínimo de cada curso (nombre, emoji, web y asignaturas), sin las lecciones. Ciberseguridad lo usa para sus botones sin cargar
 * las 48 lecciones; los cursos completos (`index.ts`) parten de aquí.
 */
import type { Course } from '@/lib/aprender/tipos';

export type CourseMeta = Omit<Course, 'lessons'>;

export const META = {
  cripto: { id: 'cripto', title: 'Secretos bien guardados', emoji: '🔐', subtitle: 'Criptografía de verdad, paso a paso: de César a HTTPS', web: 'secretos', subjects: ['cripto', 'essentials', 'webseg', 'progseg', 'segredes'] },
  so: { id: 'so', title: 'El sistema operativo por dentro', emoji: '🧠', subtitle: 'Procesos, memoria, archivos y todo lo que pasa sin que lo veas', web: 'os', subjects: ['soporte', 'adsoredes', 'hardeningso', 'virt', 'ti'] },
  redes: { id: 'redes', title: 'Cómo viajan los datos', emoji: '🌐', subtitle: 'Capas, IP, DNS, TCP y HTTP, paquete por paquete', web: 'protocol', subjects: ['redes1', 'enrut', 'conmut', 'segredes', 'wan', 'wifi', 'ccnas'] },
  ia: { id: 'ia', title: 'Inteligencia artificial sin magia', emoji: '🤖', subtitle: 'Cómo funcionan los modelos de lenguaje, RAG y los agentes', web: 'aiatlas', subjects: ['ia', 'progseg', 'ti'] },
  diseno: { id: 'diseno', title: 'Diseñado para crecer', emoji: '🏗️', subtitle: 'Cómo un sistema aguanta de 10 a 10 millones de usuarios', web: 'dts-curso', subjects: ['cloud', 'admcloud', 'segbd', 'infra', 'segcloud'] },
  arquitectura: { id: 'arquitectura', title: 'Arquitectura de sistemas', emoji: '📐', subtitle: 'Medir, estimar y decidir como en una entrevista de diseño', web: 'dts', subjects: ['cloud', 'taller', 'infra', 'titulo1', 'formul'] },
} satisfies Record<string, CourseMeta>;

export const COURSE_META: CourseMeta[] = Object.values(META);

/** Cursos que sirven para una asignatura de la malla de Ciberseguridad. */
export const coursesForSubject = (subject: string): CourseMeta[] => COURSE_META.filter((c) => c.subjects.includes(subject));
