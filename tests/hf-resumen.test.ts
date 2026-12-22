import { collect, fitOf, ramFit, installedFrom, readmeIntro, summarize, type Found } from '@/lib/hf';
import { check, done } from './helpers';

const f: Found = { id: 'bartowski/Qwen3-1.7B-GGUF', downloads: 1234, likes: 5, params: 1.7e9, free: false, updated: '2026-12-01', tags: ['gguf', 'license:apache-2.0', 'base_model:quantized:Qwen/Qwen3-1.7B', 'en', 'zh'] };
const s = summarize(f, 'chat', 11.5);
check(s.name === 'Qwen3-1.7B' && s.author === 'bartowski', 'autor y nombre');
check(s.lines.some((l) => l.includes('versión comprimida') && l.includes('Qwen/Qwen3-1.7B')), 'de qué modelo viene');
check(s.lines.some((l) => l.includes('Apache 2.0')) && s.lines.some((l) => l.includes('inglés, chino')), 'licencia e idiomas');
check(summarize({ ...f, tags: [], free: true }, 'chat', null).lines.some((l) => l.includes('sin restricciones') && !l.includes('undefined')) && summarize({ ...f, tags: [] }, 'chat', null).lines.some((l) => l.includes('no la indica')), 'sin datos no inventa');
check(fitOf(1.7e9, 11.5).level === 'comodo' && fitOf(9e9, 11.5).level === 'no' && fitOf(0, 11.5).level === 'desconocido' && fitOf(5e9, 11.5).level === 'justo', 'si cabe en la RAM');
const md = '---\nlicense: mit\n---\n# Título\n\n![logo](x.png)\n\nEste modelo es una versión pequeña que sirve para conversar en español y escribir textos cortos con buena calidad.\n\n| a | b |\n';
check(readmeIntro(md).startsWith('Este modelo es una versión pequeña') && !readmeIntro(md).includes('license'), 'resumen de la ficha');
check(installedFrom('bartowski/Qwen3-1.7B-GGUF', ['Qwen3-1.7B-Q4_K_M.gguf']) && !installedFrom('x/Gemma-9B-GGUF', ['Qwen3-1.7B-Q4_K_M.gguf']), 'ya lo tienes');
check(collect([[{ id: 'a/b', downloads: 3, likes: 2, tags: ['x'], gguf: { total: 5 } }]], 'todos')[0]!.likes === 2, 'collect guarda likes y etiquetas');
check(ramFit(2, 11.5).level === 'comodo' && ramFit(6, 11.5).level === 'justo' && ramFit(9, 11.5).level === 'no' && ramFit(2, null).level === 'desconocido', 'RAM de un modelo instalado');
done();
