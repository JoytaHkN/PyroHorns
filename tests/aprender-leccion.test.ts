import { COURSES, lessonById } from '@/data/aprender';
import { autoDelay, practiceText, stepState } from '@/lib/aprender/leccion';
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

done();
