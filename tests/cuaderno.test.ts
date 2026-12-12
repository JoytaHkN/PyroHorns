// Cuadernos como NotebookLM: prompts, citas, resumen, diálogo a dos voces y páginas web. Textos inventados.
import { LEVELS, TRANSFORMS, answered, chatPrompt, citedNumbers, duoPrompt, isWebUrl, notebookMarkdown, overviewPrompt, parseDuo, parseOverview, parseQuestions, parseQuiz, parseSlides, parseTable, pieces, tableCsv, transformPrompt, webPassages, webText } from '@/lib/cuaderno';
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
// Presentadores de 1 a 4, con personalidad.
const four = parseDuo('Marta: Hola.\nPedro: Qué tal.\nAna: Bien.\nLuis: Seguimos.', ['Ana', 'Luis', 'Marta', 'Pedro']);
check(four.map((x) => x.host).join('') === '2301', 'cuatro presentadores');
check(duoPrompt('x', 'Bio', 'normal', '', ['Ana', 'Luis', 'Marta'], { Marta: 'escéptica y directa' }).includes('Marta: escéptica y directa.') && duoPrompt('x', 'Bio', 'corto', '', ['Ana']).includes('un monólogo'), 'la orden menciona personalidades y el modo de una voz');
// Cuestionario.
const quizText = '1. P: ¿Qué produce ATP?\nA) El núcleo\nB) La mitocondria\nC) El ribosoma\nD) El lisosoma\nCorrecta: B\nPista: Se la llama la central de energía.\nExplicación: Allí ocurre la respiración celular.\n\nP: Pregunta sin opciones\nCorrecta: A\n\n**P:** ¿Dónde está el ADN?\nA) En el núcleo\nB) En la membrana\nC) En el citoplasma\nCorrecta: A';
const quiz = parseQuiz(quizText);
check(quiz.length === 2 && quiz[0]!.answer === 1 && quiz[0]!.options.length === 4 && quiz[0]!.hint.startsWith('Se la llama') && quiz[0]!.why.includes('respiración') && quiz[1]!.options.length === 3, 'cuestionario: lee opciones, correcta, pista y explicación; descarta la incompleta');
check(parseQuiz('texto suelto').length === 0, 'cuestionario sin formato: nada');
// Tabla.
const table = parseTable('Aquí va:\n| Parte | Función |\n|---|---|\n| **Núcleo** | Guarda el ADN |\n| Mitocondria | Da, energía |\n\nLéela así.');
check(table?.headers.join() === 'Parte,Función' && table.rows[0]![0] === 'Núcleo' && table.rows.length === 2, 'tabla Markdown');
check(tableCsv(table!) === '\uFEFFParte,Función\r\nNúcleo,Guarda el ADN\r\nMitocondria,"Da, energía"\r\n' && parseTable('sin tabla') === null, 'CSV con comas entre comillas');
check(tableCsv({ headers: ['a'], rows: [['=1+1x']] }).includes("'=1+1x"), 'CSV: una celda que parece fórmula se neutraliza');
// Presentación.
const slides = parseSlides('## Diapositiva 1: La célula\n- Unidad básica\n- Tiene núcleo\nNotas: Empezar con una pregunta.\n## Diapositiva 2: Conclusiones\n- Todo comienza ahí');
check(slides.length === 2 && slides[0]!.title === 'La célula' && slides[0]!.points.length === 2 && slides[0]!.notes === 'Empezar con una pregunta.' && slides[1]!.notes === '', 'presentación: título, puntos y notas');
// Transformaciones, web y exportar.
check(TRANSFORMS.length === 5 && transformPrompt('Doc.pdf', 'texto', TRANSFORMS[0]!.ask).includes('Fuente «Doc.pdf»') && LEVELS.length === 3, 'transformaciones y niveles de contexto');
check(webPassages([{ title: 'Célula', url: 'https://x.cl', snippet: 'Unidad básica.' }, { title: 'Vacío', url: 'https://y.cl', snippet: '' }]).length === 1, 'resultados web como fragmentos citables');
const md = notebookMarkdown({ name: 'Bio', overview: { summary: 'Trata de la célula.', topics: ['ADN'], questions: [] }, notes: [{ title: 'Nota 1', text: 'Texto' }], results: [{ label: 'Resumen', text: 'R' }], sources: ['a.pdf'] });
check(md.startsWith('# Bio') && md.includes('## Fuentes\n\n- a.pdf') && md.includes('## Nota 1') && md.includes('## Resumen\n\nR'), 'exportar el cuaderno a Markdown');
done();
