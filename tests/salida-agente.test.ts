import { execFileSync, spawn } from 'node:child_process';
import { contarProcesosScript, enPeligro, leerConteoProcesos, leerLimpieza, limpiarHuerfanosScript, mensajeDeSalida, murioPorSenal } from '../src/lib/salida-agente';
import { pararRealScript } from '../src/lib/probador-real';
import { check, done } from './helpers';

// 137 ya no culpa a la sesión
const m137 = mensajeDeSalida('Claude Code', 137, '');
check(/Android cerró Claude Code/.test(m137) && /No es un problema de tu sesión/.test(m137) && /continúa/.test(m137), '137 explica a Android y pide «continúa»');
check(murioPorSenal(137) && murioPorSenal(143) && murioPorSenal(-9) && !murioPorSenal(1) && !murioPorSenal(0) && !murioPorSenal(undefined), 'qué códigos son señales');
check(/tenga sesión/.test(mensajeDeSalida('Claude Code', 1, 'Not logged in · Please run /login')), 'con un error de sesión sí nombra la sesión');
check(!/sesión/.test(mensajeDeSalida('Codex', 2, 'disk full')) && /disk full/.test(mensajeDeSalida('Codex', 2, 'disk full')), 'otro error muestra su propio texto');
check(/sin decir por qué/.test(mensajeDeSalida('Claude Code', 1, '')), 'sin texto, un aviso general');

// Conteo
const c = leerConteoProcesos('N:31\nZ:2\nC:13\nA:2\n');
check(c?.total === 31 && c.zombis === 2 && c.chromium === 13 && c.claude === 2 && enPeligro(c) && !enPeligro({ total: 10, zombis: 0, chromium: 0, claude: 0 }) && leerConteoProcesos('nada') === null, 'leerConteoProcesos y el umbral');
const real = execFileSync('sh', ['-c', contarProcesosScript()]).toString();
check((leerConteoProcesos(real)?.total ?? 0) > 0, 'el guion de conteo corre de verdad');

// La limpieza: no toca lo que trabaja (un proceso normal y un hijo vivo), sí cierra un «claude -p» sin padre viejo… aquí solo se comprueba que es sh válido y que no mata al que la llama.
execFileSync('sh', ['-n', '-c', limpiarHuerfanosScript()]);
const vivo = spawn('sleep', ['30'], { stdio: 'ignore' });
const out = execFileSync('sh', ['-c', limpiarHuerfanosScript()]).toString();
check(leerLimpieza(out).quedan !== null && leerLimpieza('CHROMIUM:1\nCLAUDE:2\nN:9').cerrados === 2, 'leerLimpieza');
let sigue = true;
try { process.kill(vivo.pid!, 0); } catch { sigue = false; }
check(sigue, 'la limpieza no mata procesos normales');
vivo.kill();

// Parar el probador no toca a los demás claude
check(!/pkill -f "claude -p"/.test(pararRealScript()) && /probador-real\/\[l\]anzar\.sh/.test(pararRealScript()), 'parar el probador no mata todos los claude -p');

// «Parar» de verdad: termina al «lanzar.sh» del probador y se acaba a sí mismo sin matarse.
import { mkdirSync, mkdtempSync as mk, writeFileSync as wf, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const base = mk(join(tmpdir(), 'ph-'));
mkdirSync(join(base, 'probador-real'));
const lz = join(base, 'probador-real', 'lanzar.sh');
wf(lz, '#!/bin/sh\nsleep 60\n');
chmodSync(lz, 0o755);
const lanzado = spawn('sh', [lz], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 300));
const salidaParar = execFileSync('bash', ['-c', pararRealScript()]).toString();
await new Promise((r) => setTimeout(r, 300));
let vivoLz = true;
try { process.kill(lanzado.pid!, 0); vivoLz = lanzado.exitCode === null && lanzado.signalCode === null; } catch { vivoLz = false; }
check(/PARADO/.test(salidaParar) && !vivoLz, 'parar el probador termina su lanzar.sh y llega hasta el final');
lanzado.kill();
done();
