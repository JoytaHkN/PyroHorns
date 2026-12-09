// v1 etapa 3: documentos. Contenido inventado.
import { DOC_MARK, bestChunks, chunkText, cleanText, docContext, kindOf, packVector, type DocChunk, OCR_DATA, sourceSummary, blankPages, usablePage, exportLibrary, parseLibrary, planFiles } from '@/lib/documents';
import { buildContext } from '@/lib/context';
import type { Message } from '@/types/chat';
import { check, done } from './helpers';

check(kindOf('Informe.PDF') === 'pdf' && kindOf('a.md') === 'txt' && kindOf('b.docx') === 'docx' && kindOf('foto.jpg') === null, 'tipos');
check(cleanText('docx', '<w:p><w:r><w:t>Hola &amp; chao</w:t></w:r></w:p><w:p><w:t>Adiós</w:t></w:p>') === 'Hola & chao\nAdiós', 'DOCX');
check(cleanText('epub', '<html><head><title>x</title></head><body><p>Uno&#233;</p><script>mal()</script><p>Dos</p></body></html>') === 'Unoé\nDos', 'EPUB/HTML');
const long = Array.from({ length: 80 }, (_, i) => `Frase número ${i} del documento.`).join(' ');
const parts = chunkText(long);
check(parts.length > 2 && parts.every((p) => p.length <= 700) && parts.every((_, i) => i === 0 || long.indexOf(parts[i]!) < long.indexOf(parts[i - 1]!) + parts[i - 1]!.length), 'fragmentos acotados y con solape');
check(parts.at(-1)!.endsWith('Frase número 79 del documento.') && chunkText('').length === 0, 'no pierde el final');
const unit = (a: number, b: number) => [a / Math.hypot(a, b), b / Math.hypot(a, b)];
const chunks: DocChunk[] = [
  { docId: 'd', pos: 0, text: 'el auto', vec: packVector(unit(1, 0.1)) },
  { docId: 'd', pos: 1, text: 'la receta', vec: packVector(unit(0.1, 1)) },
];
const found = bestChunks(unit(1, 0), chunks);
check(found.length === 1 && found[0]!.text === 'el auto' && found[0]!.score > 0.95, 'solo lo que se parece, lo mejor primero');
const context = docContext(found, [{ id: 'd', name: 'manual.pdf', active: true, chunks: 2, createdAt: 0 }]);
check(context.startsWith(DOC_MARK) && context.includes('«manual.pdf»: el auto'), 'cita el archivo');
const msg = (id: number, role: 'user' | 'assistant', content: string, assist?: string): Message => ({ id: `${id}`, role, content, createdAt: id, status: 'done', ...(assist ? { assist } : {}) });
const built = buildContext([msg(0, 'user', 'uno', context), msg(1, 'assistant', 'ok'), msg(2, 'user', 'dos', context)], { contextTokens: 8192 });
check(built[0]!.content === 'uno' && built[2]!.content.includes('el auto'), 'los fragmentos no se acumulan turno tras turno (velocidad)');
const have = [{ id: 'x', name: 'a.pdf', active: true, chunks: 1, createdAt: 0, library: 'L', source: 's/a', stamp: '1:1' }];
const file = (name: string, source: string, stamp: string) => ({ name, source, stamp });
const plan = planFiles(have, 'L', [file('a.pdf', 's/a', '1:1'), file('b.txt', 's/b', '2:2'), file('b.txt', 's/copia/b', '2:2'), file('foto.jpg', 's/f', '3:3')]);
check(plan.same === 2 && plan.unsupported === 1 && plan.read.length === 1 && plan.read[0]!.file.name === 'b.txt', 'salta lo repetido y lo que no se lee');
check(planFiles(have, 'L', [file('a.pdf', 's/a', '9:9')]).read[0]!.id === 'x', 'un archivo cambiado reemplaza al anterior');
check(planFiles(have, 'Otra', [file('a.pdf', 's/a', '1:1')]).read.length === 1, 'cada biblioteca tiene lo suyo');
const mine = parseLibrary('x.pyro.json', exportLibrary('Redes', [{ name: 'a', chunks: [{ text: 'hola', vec: 'AA==' }] }]));
check(mine.name === 'Redes' && mine.docs[0]!.chunks?.[0]?.vec === 'AA==', 'la exportada vuelve con sus vectores');
const other = parseLibrary('manual.jsonl', '{"page_content":"uno","metadata":{"source":"m.pdf"}}\n{"page_content":"dos","metadata":{"source":"m.pdf"}}\n{"text":"tres"}');
check(other.name === 'manual' && other.docs.length === 2 && other.docs[0]!.name === 'm.pdf' && other.docs[0]!.text === 'uno\n\ndos', 'JSONL de otro programa, agrupado por origen');
check(parseLibrary('l.json', '{"chunks":["a","b"]}').docs[0]!.text === 'a\n\nb', 'lista de textos');
for (const bad of ['no es json', '[{"x":1}]']) {
  let failed = false;
  try {
    parseLibrary('l.json', bad);
  } catch {
    failed = true;
  }
  check(failed, 'rechaza lo que no trae texto');
}
check(JSON.stringify(blankPages(['Texto de la página uno, con bastante contenido.', '  \n ', '12', 'Otra página con texto suficiente aquí.'])) === '[1,2]', 'páginas sin texto');
check(usablePage('La revisión técnica debe hacerse antes de marzo.', 80) && !usablePage('La revisión técnica debe hacerse antes de marzo.', 20) && !usablePage('.,;: ~~ // \\ |||| 1234567890 --- ::::', 90), 'solo se fía de lo reconocido con confianza y con letras');
check(/^[0-9a-f]{64}$/.test(OCR_DATA.sha256) && /tessdata_fast\/[0-9a-f]{40}\//.test(OCR_DATA.url), 'el idioma va fijado por commit y huella (S12-B)');
const sum = sourceSummary([
  { name: 'a.pdf', source: 's/a', stamp: '1048576:1' },
  { name: 'a.pdf', source: 's/a', stamp: '1048576:1' },
  { name: 'b.docx', source: 's/b', stamp: '2097152:2' },
  { name: 'foto.jpg', source: 's/f', stamp: '5:3' },
]);
check(sum.files === 2 && sum.byKind.pdf === 1 && sum.byKind.docx === 1 && sum.unsupported === 1 && sum.megabytes === 3, 'resumen de fuentes: sin repetidos, por tipo y en MB');
done();
