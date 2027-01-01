// P097: «Sigue con» en Aprender informática.
import { sigueCon, type CursoMin } from '@/lib/aprender/sigue-con';
import { check, done } from './helpers';

const L = (...ids: string[]) => ids.map((id) => ({ id, title: `T${id}` }));
const cursos: CursoMin[] = [{ id: 'a', title: 'A', lessons: L('1', '2', '3') }, { id: 'b', title: 'B', lessons: L('1', '2') }];
const hechas = (...k: string[]) => (c: string, l: string) => k.includes(`${c}/${l}`);

check(sigueCon(cursos, hechas(), null)?.lessonId === '1' && sigueCon(cursos, hechas(), null)?.courseId === 'a', 'sin nada abierto, la primera del primer curso');
check(sigueCon(cursos, hechas('a/1'), 'a/1')?.lessonId === '2', 'terminada la última abierta, la siguiente');
check(sigueCon(cursos, hechas(), 'a/2')?.lessonId === '2', 'si la abierta no está terminada, sigue con ella');
check(sigueCon(cursos, hechas('a/2', 'a/3'), 'a/3')?.lessonId === '1', 'al final del curso vuelve a la primera sin hacer de ese curso');
const r = sigueCon(cursos, hechas('a/1', 'a/2', 'a/3'), 'a/3');
check(r?.courseId === 'b' && r.numero === 1 && r.de === 2 && r.hechas === 0, 'con el curso completo, pasa al siguiente con lo que lleva');
check(sigueCon(cursos, hechas('a/1', 'a/2', 'a/3', 'b/1', 'b/2'), 'b/2') === null, 'todo hecho: no hay siguiente');
check(sigueCon(cursos, hechas(), 'borrado/9')?.courseId === 'a', 'una última que ya no existe no rompe nada');
done();
