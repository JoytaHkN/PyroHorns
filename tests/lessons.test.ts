import { MALLA } from '@/data/ciber';
import { LESSONS, lessonsFor } from '@/data/lessons';
import { parseBlocks } from '@/components/markdown-parse';
import { check, done } from './helpers';

const subjects = MALLA.flatMap((b) => b.subjects);
check(LESSONS.every((l) => subjects.some((s) => s.id === l.subject)), 'cada lección es de una asignatura de la malla');
check(lessonsFor('conmut').length === 6 && lessonsFor('ti').length === 4, 'las dos asignaturas del bimestre 5 tienen lecciones');
check(LESSONS.every((l) => l.cards.length >= 2 && l.cards.every((c) => c.q && c.a)), 'cada lección trae preguntas');
check(new Set(LESSONS.flatMap((l) => l.cards.map((c) => c.q))).size === LESSONS.flatMap((l) => l.cards).length, 'sin preguntas repetidas');
check(LESSONS.every((l) => parseBlocks(l.body).every((b) => b.kind !== 'table' || b.rows.every((r) => r.length === b.rows[0]!.length))) && LESSONS.some((l) => parseBlocks(l.body).some((b) => b.kind === 'table')), 'las tablas se leen');
done();
