// Cuadernos como NotebookLM: prompts, citas, resumen, diálogo a dos voces y páginas web. Textos inventados.
import { answered, chatPrompt, citedNumbers, duoPrompt, isWebUrl, overviewPrompt, parseDuo, parseOverview, parseQuestions, pieces, webText } from '@/lib/cuaderno';
import { check, done } from './helpers';

const passages = [{ doc: 'Biología.pdf', text: 'La mitocondria produce ATP.' }, { doc: 'Notas.txt', text: 'El núcleo guarda el ADN.' }];
const prompt = chatPrompt('¿Qué hace la mitocondria?', passages, 'guia', 'corta');
check(prompt.includes('[1] (Biología.pdf) La mitocondria produce ATP.') && prompt.includes('[2] (Notas.txt)') && prompt.includes('Pregunta: ¿Qué hace la mitocondria?'), 'la orden numera los fragmentos con su fuente');
check(prompt.includes('No encuentro eso en tus fuentes.') && prompt.includes('tutor') && prompt.includes('Máximo 3 frases'), 'incluye la salida «no lo encuentro», el estilo y el largo');
check(chatPrompt('x', [{ doc: 'a', text: 'y'.repeat(2000) }], 'normal', 'normal').length < 1500, 'los fragmentos largos se recortan');
check(citedNumbers('Produce energía [1]. Y guarda ADN [2][1]. Algo [9].', 2).join() === '1,2', 'citas: sin repetir y solo las que existen');
const parts = pieces('Produce ATP [1] y más [2].', 2);
check(parts.map((p) => (p.kind === 'cite' ? `#${p.n}` : p.text)).join('|') === 'Produce ATP |#1| y más |#2|.', 'la respuesta se parte en texto y citas');
check(pieces('Sin citas', 2).length === 1 && pieces('Cita falsa [7]', 2).every((p) => p.kind === 'text'), 'una cita que no existe queda como texto');
check(!answered('No encuentro eso en tus fuentes.') && answered('Sí [1].') && !answered(''), 'saber si respondió');
check(parseQuestions('1. ¿Qué es la mitocondria?\n- Para qué sirve el núcleo?\nTexto suelto\n3) ¿Cómo se produce ATP?').join('|') === '¿Qué es la mitocondria?|¿Para qué sirve el núcleo?|¿Cómo se produce ATP?', 'preguntas sugeridas limpias');
const ov = parseOverview('## Resumen\nTrata de la célula.\nY sus partes.\n## Temas\n- Mitocondria\n- Núcleo\n## Preguntas\n1. ¿Qué es la célula?\n2. ¿Dónde está el ADN?');
check(ov.summary === 'Trata de la célula. Y sus partes.' && ov.topics.join() === 'Mitocondria,Núcleo' && ov.questions.length === 2, 'resumen del cuaderno con temas y preguntas');
check(parseOverview('Solo un texto libre sin títulos.').summary === 'Solo un texto libre sin títulos.' && parseOverview('').topics.length === 0, 'si el modelo no usa títulos, todo es el resumen');
check(overviewPrompt('texto', 'Bio').includes('## Preguntas'), 'la orden del resumen pide los tres títulos');
const duo = parseDuo('**Ana:** Hola, hoy hablamos de células.\nLuis: ¡Qué bien!\n- Ana: La mitocondria da energía.\n\nLuis：Y el núcleo guarda el ADN.');
check(duo.map((t) => t.host).join('') === '0101' && duo[3]!.text === 'Y el núcleo guarda el ADN.', 'diálogo: Ana y Luis, con negritas, viñetas y dos puntos anchos');
check(parseDuo('Una frase.\nOtra frase.\nTercera.').map((t) => t.host).join('') === '010', 'sin nombres, se alternan');
check(duoPrompt('x', 'Bio', 'corto', 'la energía').includes('6 intervenciones') && duoPrompt('x', 'Bio', 'largo', '').includes('16 intervenciones') && duoPrompt('x', 'Bio', 'normal', 'la energía').includes('Enfócate en: la energía'), 'la orden del diálogo lleva largo y enfoque');
const page = webText('<html><head><title>Mi &amp; página</title><style>p{}</style></head><body><nav>Menú</nav><h1>Título</h1><p>Hola &eacute; mundo&nbsp;feliz</p><script>alert(1)</script><p>Segundo</p></body></html>');
check(page.title === 'Mi & página' && page.text === 'Título\n\nHola é mundo feliz\n\nSegundo', `texto de una página web (${JSON.stringify(page.text)})`);
check(isWebUrl('https://es.wikipedia.org/wiki/Célula') && !isWebUrl('http://x.cl') && !isWebUrl('hola') && !isWebUrl('https://a b'), 'solo https');
done();
