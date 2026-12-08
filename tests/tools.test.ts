import { allowedRequests, parseTime } from '@/lib/automations';
// v1 etapa 2: herramientas y permisos. Datos inventados.
import { asksHow, codeIn, fileAsked, runAsked, runCommand, parseTool, resolvePath, runsAlone, sharesStorage, toolInstructions, type Entry } from '@/lib/tools';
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
const cmd = parseTool('```herramienta\nejecutar: python3 saludo.py\n```');
check(cmd?.tool === 'ejecutar' && cmd.command === 'python3 saludo.py', 'ejecutar');
const script = parseTool('```herramienta\nejecutar:\ncd src\nls -la\n```');
check(script?.tool === 'ejecutar' && script.command === 'cd src\nls -la', 'ejecutar varias líneas');
check(toolInstructions('edits', true).includes('ejecutar:') && !toolInstructions('edits').includes('ejecutar:'), 'solo con Linux instalado');
check(asksHow('¿Cómo se instala git en Ubuntu?') && asksHow('Explícame cómo borrar una carpeta') && !asksHow('Instala git') && !asksHow('Ejecuta saludo.py y dime qué sale') && !asksHow('¿Qué versión de Python hay?'), 'pedir una explicación no es pedir que se haga');
check(!sharesStorage('edits') && sharesStorage('ask') && sharesStorage('full'), '«Aceptar ediciones» no ve /sdcard al ejecutar (S1)');
check(runsAlone('edits', read!) && !runsAlone('edits', { tool: 'internet', query: 'x' }) && runsAlone('full', { tool: 'internet', query: 'x' }) && !runsAlone('ask', read!) && !runsAlone('plan', read!), 'permisos (S1)');
check(toolInstructions('off') === '' && toolInstructions('edits').includes('herramienta') && !toolInstructions('plan').includes('```'), 'instrucciones según el permiso');

// Visto en el móvil: «crea saludo.py que imprima hola» y «Ejecutalo».
check(fileAsked('crea saludo.py que imprima hola') === 'saludo.py' && fileAsked('¿cómo creo un archivo main.py?') === null && fileAsked('lee notas.txt') === null, 'qué archivo se pide crear');
check(!!runAsked('Ejecutalo') && !!runAsked('ejecútalo por favor') && runAsked('ahora corre saludo.py')?.file === 'saludo.py' && !runAsked('¿cómo lo ejecuto?') && !runAsked('ejecuta un análisis de mi dieta'), 'la orden de ejecutar');
const reply = '```python\n# saludo.py\nprint("Hola")\n```\nSe imprimirá:\n```\nHola\n```';
check(codeIn(reply)?.lang === 'python' && codeIn(reply)!.code.endsWith('print("Hola")'), 'toma el código, no la salida inventada');
check(runCommand('saludo.py', codeIn(reply)) === "cat > saludo.py <<'PYRO_FIN'\n# saludo.py\nprint(\"Hola\")\nPYRO_FIN\npython3 saludo.py", 'guarda y ejecuta');
check(runCommand('a.py', null) === 'python3 a.py' && runCommand('../x.sh', null) === null && runCommand('a b.sh', null) === null && runCommand(undefined, null) === null, 'sin rutas raras');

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
check(allowedRequests(['archivos']).join() === 'listar,leer,escribir' && allowedRequests([]).length === 0, 'cada tarea, solo sus herramientas (S2)');
check(parseTime('7:30')?.minute === 30 && parseTime('0730')?.hour === 7 && parseTime('8')?.hour === 8 && parseTime('25:00') === null && parseTime('mañana') === null, 'la hora de una tarea');
done();
