import { COURSES, lessonById } from '@/data/aprender';
import { autoDelay, initialStep, practiceText, quizScore, stepState } from '@/lib/aprender/leccion';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

const dh = lessonById('cripto', 'dh')!.lesson;
check(stepState(dh, 0).publico === 'p = 23 · g = 5' && stepState(dh, 0).ana === undefined, 'paso 1: solo lo que ya se mostró');
check(stepState(dh, 2).ana === 'a = 6 🤫' && stepState(dh, 2).eva === 've 8 y 19', 'los textos chicos se acumulan');
check(stepState(dh, 3).ana === 'secreto: 2' && stepState(dh, 3).publico === 'p = 23 · g = 5', 'un paso posterior los reemplaza');
check(JSON.stringify(stepState(dh, 99)) === JSON.stringify(stepState(dh, dh.steps.length - 1)), 'un paso fuera de rango no rompe');

const caesar = lessonById('cripto', 'cesar')!.lesson;
check(autoDelay(caesar, 0) >= 5000 && autoDelay(caesar, 99) === 5000, 'modo automático: al menos 5 s por paso');
const longest = Math.max(...COURSES.flatMap((c) => c.lessons.flatMap((l) => l.steps.map((_, i) => autoDelay(l, i)))));
check(longest < 20_000, `ningún paso automático se queda más de 20 s (${longest} ms)`);

const text = practiceText(caesar.practice!);
check(text.includes('```bash\nmkdir -p ~/aprender/cesar') && text.includes('**Para pensar:**'), 'la práctica es un bloque bash enviable a la terminal');

for (const r of ['/aprender', '/aprender-curso', '/aprender-leccion', '/aprender-web']) check(tabIdFor(r) === 'explorar', `${r} queda en Explorar`);

// Repaso: respuestas de una lección con 2 preguntas al pasar a otra con 1 (antes se caía la pantalla).
const rsa = lessonById('cripto', 'rsa')!.lesson.quiz!;
const hash = lessonById('cripto', 'hash')!.lesson.quiz!;
check(rsa.length === 2 && hash.length === 1, 'hay lecciones con distinta cantidad de preguntas');
check(quizScore(hash, [hash[0]!.answer, 0]).finished && quizScore(hash, [hash[0]!.answer, 0]).correct === 1, 'respuestas de más no rompen ni suman');
check(!quizScore(rsa, [rsa[0]!.answer]).finished && quizScore(rsa, [rsa[0]!.answer]).correct === 1, 'respuestas de menos: aún no termina');
check(!quizScore([], []).finished && !quizScore(hash, [null]).finished, 'sin preguntas o sin responder no cuenta como terminado');

// Paso inicial: el de otra lección más larga no se cuela (antes «Siguiente lección» abría casi al final).
check(initialStep(undefined, 5) === 0 && initialStep({ step: 3, done: true }, 5) === 0, 'lección nueva o terminada: desde el principio');
check(initialStep({ step: 3, done: false }, 5) === 3 && initialStep({ step: 9, done: false }, 5) === 4 && initialStep({ step: -2, done: false }, 5) === 0, 'donde quedaste, siempre dentro de la lección');

done();
