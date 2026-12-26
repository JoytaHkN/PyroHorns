// Consumo de CPU para Diagnóstico: de dos muestras acumuladas salen los núcleos de media, quién gastó y el resumen.
import { BG_BUSY, cpuEntry, cpuLine, cpuSummary, parseCpu, span, type CpuEntry } from '@/lib/cpu-monitor';
import { check, done } from './helpers';

const raw = (at: number, app: number, others: number, threads: [number, string, number][], procs: [number, string, number][]) =>
  JSON.stringify({ at, cores: 8, app, others, threads, procs });

check(parseCpu(null) === null && parseCpu('no json') === null && parseCpu('{"at":1,"app":-1}') === null, 'muestras inválidas o sin módulo');
const a = parseCpu(raw(10_000, 5_000, 1_000, [[1, 'mqt_js', 3_000], [2, 'ggml', 100], [3, 'ggml', 100]], [[50, 'proot', 900], [51, 'python3.11', 100]]))!;
check(!!a && a.cores === 8 && a.threads.length === 3 && a.procs.length === 2, 'lee la muestra');
check(parseCpu(JSON.stringify({ at: 1, app: 2, threads: [[1, 'ok', 3], ['x'], null] }))!.threads.length === 1, 'descarta filas rotas');

// 60 s después: la app gastó 30 s de CPU (0,5 núcleos); los dos hilos «ggml» suman 24 s; un proceso nuevo cuenta entero.
const b = parseCpu(raw(70_000, 35_000, 61_000, [[1, 'mqt_js', 6_000], [2, 'ggml', 12_100], [3, 'ggml', 12_100], [4, 'nuevo', 300]], [[50, 'proot', 1_500], [51, 'python3.11', 54_100], [60, 'node', 6_000]]))!;
const e = cpuEntry(a, b, { end: new Date(2026, 11, 26, 14, 5).getTime(), bg: false, thermal: 1, tempC: 38.5 })!;
check(e.ms === 60_000 && Math.abs(e.app - 0.5) < 1e-9 && Math.abs(e.others - 1) < 1e-9, 'núcleos de media de la app y de lo aparte');
check(e.threads[0]![0] === 'ggml' && Math.abs(e.threads[0]![1] - 0.4) < 1e-9 && e.threads[1]![0] === 'mqt_js' && Math.abs(e.threads[1]![1] - 0.05) < 1e-9, 'hilos sumados por nombre y ordenados');
check(e.threads.length === 2, 'lo que gastó menos de 0,01 núcleos no aparece');
check(e.procs[0]![0] === 'python3.11' && Math.abs(e.procs[0]![1] - 0.9) < 1e-9 && e.procs[1]![0] === 'node' && Math.abs(e.procs[1]![1] - 0.1) < 1e-9, 'procesos aparte: uno nuevo cuenta entero');
check(cpuEntry(a, { ...a, at: a.at + 500 }, { end: 0, bg: false, thermal: 0, tempC: 0 }) === null, 'un intervalo de menos de 1 s no se guarda');
check(cpuEntry(b, { ...b, at: b.at + 60_000, others: b.others - 5_000 }, { end: 0, bg: false, thermal: 0, tempC: 0 })!.others === 0, 'lo aparte nunca baja de 0');

const line = cpuLine(e);
check(line === '14:05 · 60 s en uso · app 0,50 (ggml 0,40 · mqt_js 0,05) · aparte 1,00 (python3.11 0,90 · node 0,10 · proot 0,01) · térmico ligero · batería 38,5 °C', 'un renglón legible');
check(span(30_000) === '30 s' && span(30 * 60_000) === '30 min' && span(3 * 3_600_000) === '3,0 h', 'duraciones');

// Resumen: en uso y en segundo plano por separado; aviso si en segundo plano gasta.
const quiet: CpuEntry = { ...e, end: e.end + 1_800_000, ms: 1_800_000, bg: true, app: 0.02, others: 0, threads: [['mqt_js', 0.02]], procs: [], thermal: 0, tempC: 33 };
const s1 = cpuSummary([e, quiet]);
check(s1[0]!.includes('8') && s1.some((l) => l.startsWith('En uso (60 s): app 0,50')) && s1.some((l) => l.startsWith('En segundo plano (30 min): app 0,02')), 'resumen en uso y en segundo plano');
check(s1.some((l) => l.startsWith('Más caliente a las 14:05: térmico ligero, batería 38,5 °C')), 'el momento más caliente');
check(!s1.some((l) => l.startsWith('Aviso')), 'sin aviso si en segundo plano casi no gasta');
const busyBg: CpuEntry = { ...quiet, app: BG_BUSY + 0.3 };
check(cpuSummary([e, busyBg]).some((l) => l.startsWith('Aviso: en segundo plano la app gastó 0,50')), 'aviso si gasta en segundo plano');
check(cpuSummary([])[0]!.startsWith('Aún sin medidas'), 'sin medidas todavía');
check(s1.some((l) => l.startsWith('Hilos de la app que más gastaron: ')) && s1.some((l) => l.startsWith('Procesos aparte que más gastaron: python3.11')), 'lo que más gastó en la hora');
done();
