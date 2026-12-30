// P038, punto 3 (P003 y P025): el consumo de Claude Code desde el inicio de cada proyecto, recuperado de sus registros.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claveDeCarpeta, guionConsumo, leerConsumo, mezclarConsumo, ordenConsumo, porProyecto } from '@/lib/consumo-pasado';
import { debianPath } from '@/lib/video-texto';
import { check, done } from './helpers';

const raiz = mkdtempSync(join(tmpdir(), 'consumo-'));
const uno = join(raiz, 'cuenta1');
const dos = join(raiz, 'cuenta2');
const j = (o: unknown) => JSON.stringify(o);
const usuario = (cwd: string, texto: string) => j({ type: 'user', cwd, sessionId: 's1', message: { role: 'user', content: texto } });
const resultado = (cwd: string) => j({ type: 'user', cwd, sessionId: 's1', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } });
const respuesta = (id: string, entrada: number, salida: number) =>
  j({ type: 'assistant', sessionId: 's1', message: { id, usage: { input_tokens: entrada, cache_read_input_tokens: 100, cache_creation_input_tokens: 10, output_tokens: salida } } });
const costo = (usd: number) => j({ type: 'cost-state', sessionId: 's1', totalCostUSD: usd });
try {
  mkdirSync(join(uno, '-workspace-proyecto-a', 's1', 'subagents'), { recursive: true });
  mkdirSync(join(uno, '-workspace-proyecto-b'), { recursive: true });
  // Sesión del proyecto A: dos procesos (el costo vuelve a 0 al abrir otro), una respuesta repetida (se guarda por bloques) y una
  // respuesta de herramienta que no cuenta como pedido.
  writeFileSync(
    join(uno, '-workspace-proyecto-a', 's1.jsonl'),
    [usuario('/workspace/proyecto-a', 'haz algo'), respuesta('m1', 5, 50), respuesta('m1', 5, 50), resultado('/workspace/proyecto-a'), costo(0.5), costo(1.25), 'no es json', usuario('/workspace/proyecto-a', 'otra cosa'), respuesta('m2', 5, 20), costo(0.75)].join('\n'),
  );
  writeFileSync(join(uno, '-workspace-proyecto-a', 's1', 'subagents', 'agente.jsonl'), [j({ type: 'assistant', cwd: '/workspace/proyecto-a', isSidechain: true, sessionId: 's1', message: { id: 'm3', usage: { input_tokens: 1, output_tokens: 9 } } })].join('\n'));
  writeFileSync(join(uno, '-workspace-proyecto-b', 's2.jsonl'), [j({ type: 'user', cwd: '/sdcard/IA/b', sessionId: 's2', message: { content: 'hola' } }), costo(0.1)].join('\n'));
  // La Cuenta 2 enlaza la misma carpeta de registros: no se cuenta dos veces.
  mkdirSync(dos, { recursive: true });
  symlinkSync(uno, join(dos, 'projects'));

  const r = spawnSync(process.execPath, ['-e', guionConsumo([uno, join(dos, 'projects')])], { encoding: 'utf8' });
  check(r.status === 0, `el guion corre en Node (${r.stderr.trim().slice(0, 200)})`);
  const datos = leerConsumo(`0\n${r.stdout}`);
  check(!!datos, 'se lee la línea CONSUMO');
  const a = datos?.['/workspace/proyecto-a'];
  check(a?.turns === 2, `pedidos: solo los escritos por la persona (salió ${a?.turns})`);
  check(a?.written === 50 + 20 + 9, `escritos: cada respuesta una vez, con los subagentes (salió ${a?.written})`);
  check(a?.read === 115 + 115 + 1, `leídos: entrada + memoria (salió ${a?.read})`);
  check(Math.abs((a?.cost ?? 0) - 2) < 1e-9, `costo: 1,25 del primer proceso + 0,75 del segundo (salió ${a?.cost})`);
  check(Math.abs((datos?.['/sdcard/IA/b']?.cost ?? 0) - 0.1) < 1e-9, 'otro proyecto, aparte');

  // La orden de Debian lleva el guion en base64 y no depende de comillas.
  const orden = ordenConsumo((s) => Buffer.from(s).toString('base64'), [uno]);
  check(/^command -v node/.test(orden) && !orden.includes('readdirSync'), 'la orden pide Node y lleva el guion codificado');
  const r2 = spawnSync('sh', ['-c', orden], { encoding: 'utf8' });
  check(r2.status === 0 && /CONSUMO /.test(r2.stdout), 'la orden completa funciona en un shell');
} finally {
  rmSync(raiz, { recursive: true, force: true });
}

check(leerConsumo('0\nnada') === null && leerConsumo('CONSUMO {roto') === null, 'sin la línea o rota: null');
check(leerConsumo('CONSUMO {"/x":{"read":-3,"cost":"a","turns":2}}')?.['/x']?.read === 0, 'valores raros quedan en 0');

// --- de carpeta de Debian a proyecto de la app ---
const ws = '/data/user/0/app/files/linux/workspace';
const aDebian = (k: string) => debianPath(k, ws);
check(claveDeCarpeta('/workspace/repos/x', [`${ws}/repos/x`], aDebian, ws) === `${ws}/repos/x`, 'carpeta de /workspace → el proyecto conocido');
check(claveDeCarpeta('/sdcard/IA/y', ['/storage/emulated/0/IA/y'], aDebian, ws) === '/storage/emulated/0/IA/y', '/sdcard → la ruta del teléfono conocida');
check(claveDeCarpeta('/workspace/nuevo', [], aDebian, ws) === `${ws}/nuevo`, 'sin conocerlo: se traduce /workspace');
check(claveDeCarpeta('/workspace/repos/x/modules', [`${ws}/repos`, `${ws}/repos/x`], aDebian, ws) === `${ws}/repos/x`, 'una subcarpeta cuenta para el proyecto más cercano');
const juntos = porProyecto({ '/a': { read: 1, written: 2, cost: 3, turns: 4 }, '/b': { read: 1, written: 1, cost: 1, turns: 1 } }, () => 'P');
check(juntos.P?.turns === 5 && juntos.P?.cost === 4, 'varias carpetas del mismo proyecto se suman');

// --- mezclar sin contar dos veces ---
const app = { P: { read: 10, written: 5, cost: 1, turns: 3 } };
const m = mezclarConsumo(app, { P: { read: 100, written: 2, cost: 4, turns: 30 }, Q: { read: 1, written: 1, cost: 0.5, turns: 1 }, V: { read: 0, written: 0, cost: 0, turns: 0 } });
check(m.P?.read === 100 && m.P?.written === 5 && m.P?.cost === 4 && m.P?.turns === 30, 'se queda el mayor de cada campo (no se suma)');
check(!!m.Q && !m.V, 'entra un proyecto nuevo; uno vacío no');
check(app.P.read === 10, 'no cambia lo recibido');

// --- pantallas ---
check(/revisarConsumoPasado\(\)/.test(readFileSync('src/app/uso.tsx', 'utf8')) && /revisarConsumoPasado\(\)/.test(readFileSync('src/app/taller-chat.tsx', 'utf8')), 'Uso y el Taller lo revisan al abrirse');
check(/CADA_CUANTO_MS/.test(readFileSync('src/lib/consumo-pasado-run.ts', 'utf8')), 'como mucho cada 6 horas');

done();
