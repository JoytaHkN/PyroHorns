// v1 etapa 3: documentos. Contenido inventado.
import { DOC_MARK, bestChunks, chunkText, cleanText, docContext, kindOf, packVector, type DocChunk } from '@/lib/documents';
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
done();
