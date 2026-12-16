import { chapterScriptPrompt, parseChapters } from '@/lib/cuaderno-audio';
import { check, done } from './helpers';

const raw = `## Introducción
Hoy vemos las células.
## Capítulo 1: La membrana
La membrana separa el interior del exterior.
Deja pasar algunas sustancias.
## Capítulo 2: El núcleo
Guarda el material genético.
## Cierre
Eso es lo esencial.`;

const chapters = parseChapters(raw);
check(chapters.length === 4, 'separa introducción, dos capítulos y cierre');
check(chapters[0]!.title === 'Introducción', 'toma el título de la introducción');
check(chapters[1]!.title === 'Capítulo 1: La membrana', 'conserva el título completo del capítulo');
check(chapters[1]!.body === 'La membrana separa el interior del exterior. Deja pasar algunas sustancias.', 'une las líneas del cuerpo en una sola frase continua');
check(chapters[3]!.body === 'Eso es lo esencial.', 'toma el cierre');

check(parseChapters('sin títulos, solo texto suelto').length === 0, 'sin un «## » no hay capítulos');
check(parseChapters('## Vacío\n').length === 0, 'un título sin cuerpo no cuenta como capítulo');

const prompt = chapterScriptPrompt('contexto', 'Biología', 4);
check(prompt.includes('## Introducción') && prompt.includes('## Cierre'), 'pide la estructura exacta con introducción y cierre');
check(prompt.includes('Biología'), 'incluye el nombre de la materia');
check(prompt.includes('520'), 'calcula las palabras aproximadas según los minutos pedidos (4 min × 130 ppm)');

done();
