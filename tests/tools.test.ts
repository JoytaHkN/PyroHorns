// v1 etapa 2: herramientas y permisos. Datos inventados.
import { parseTool, resolvePath, runsAlone, toolInstructions, type Entry } from '@/lib/tools';
import { extractActions } from '@/lib/assistant/actions';
import { check, done } from './helpers';

const read = parseTool('Voy a mirarlo.\n```herramienta\nusar: leer\ndato: notas/lista.txt\n```');
check(read?.tool === 'leer' && read.path === 'notas/lista.txt', 'leer');
const write = parseTool('```herramienta\nusar: escribir\ndato: saludo.py\ncontenido:\nprint("hola")\nprint("chao")\n```');
check(write?.tool === 'escribir' && write.content === 'print("hola")\nprint("chao")', 'escribir con varias líneas');
check(parseTool('```herramienta\nusar: borrar\ndato: x\n```') === null && parseTool('```python\nprint(1)\n```') === null && parseTool('hola') === null, 'lo demás no es una herramienta');
check(extractActions('```herramienta\nusar: leer\ndato: a.txt\n```').actions.length === 0, 'no se confunde con las acciones del asistente');
check(parseTool('```herramienta\nleer: a.txt\n```')?.tool === 'leer' && parseTool('```herramienta\nlistar\ndato: Proyecto\n```')?.tool === 'listar', 'una línea, o el nombre solo con «dato»');
const w2 = parseTool('```herramienta\nescribir: c.txt\npan\nleche\n```');
check(w2?.tool === 'escribir' && w2.content === 'pan\nleche', 'escribir en formato corto');
check(runsAlone('edits', read!) && !runsAlone('edits', { tool: 'internet', query: 'x' }) && runsAlone('full', { tool: 'internet', query: 'x' }) && !runsAlone('ask', read!) && !runsAlone('plan', read!), 'permisos (S1)');
check(toolInstructions('off') === '' && toolInstructions('edits').includes('herramienta') && !toolInstructions('plan').includes('```'), 'instrucciones según el permiso');

const tree: Record<string, Entry[]> = {
  r1: [{ name: 'Sub', uri: 'sub', isDir: true }, { name: 'a.txt', uri: 'a', isDir: false }],
  sub: [{ name: 'b.txt', uri: 'b', isDir: false }],
  r2: [],
};
const roots = [{ uri: 'r1', name: 'Proyecto' }, { uri: 'r2', name: 'Otra' }];
const at = (p: string) => resolvePath(p, roots, (u) => tree[u] ?? []);
check(at('a.txt').entry?.uri === 'a' && at('Proyecto/sub/b.txt').entry?.uri === 'b' && at('Otra/nuevo.txt').folder === 'r2' && !at('Otra/nuevo.txt').entry, 'resuelve dentro de las carpetas');
const fails = (p: string, r = roots) => {
  try {
    resolvePath(p, r, (u) => tree[u] ?? []);
    return false;
  } catch {
    return true;
  }
};
check(fails('../secreto') && fails('Proyecto/sub/../../x') && fails('no/existe.txt') && fails('a.txt', []), 'no se sale ni inventa carpetas');
done();
