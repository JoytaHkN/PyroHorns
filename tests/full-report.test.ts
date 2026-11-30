// P36: informe completo, registro de eventos y mensajes de espera.
import { DIAG_VALUE_MAX, diag, diagText, formatEvent, recentEvents, setDiagSink, setDiagTextSink } from '@/lib/diag-log';
import { formatFullReport, parseFull, reportFileName, type AppSnapshot, type FullDiagnostics } from '@/lib/full-report';
import { MUSINGS, waitingText } from '@/lib/waiting';
import { check, done } from './helpers';

check(formatEvent('voz', 'texto', { ms: 1234.5678, ok: true, vacio: '', nada: undefined }) === 'voz texto ms=1234.57 ok=true', 'formato de un evento');
check(formatEvent('a', 'b', { s: 'x'.repeat(200) }).includes('x'.repeat(200)), 'un error largo se guarda entero (versiones de prueba)');
check(formatEvent('a', 'b', { s: 'x'.repeat(DIAG_VALUE_MAX + 50) }).length <= DIAG_VALUE_MAX + 10, 'con un tope para no llenar la memoria');
const lines: string[] = [];
setDiagSink((l) => lines.push(l));
diag('app', 'inicio');
setDiagSink(() => {
  throw new Error('disco lleno');
});
diag('app', 'estado', { valor: 'background' });
setDiagSink(null);
check(lines.join() === 'app inicio' && recentEvents().length === 2, 'se guarda y un fallo al guardar no rompe nada');

// Textos solo con el interruptor (S9, elegido el 2026-11-29).
const texts: string[] = [];
let on = false;
setDiagTextSink((l) => texts.push(l), () => on);
diagText('oido', 'llama a Ana');
check(texts.length === 0, 'apagado: no se guarda ningún texto');
on = true;
diagText('enviado', '  hola\nmundo ');
diagText('respuesta', '');
check(texts.join() === 'enviado: hola mundo' && recentEvents().length === 2, 'encendido: se guarda aparte de los eventos');

const native: FullDiagnostics = {
  device: 'Marca Modelo',
  android: '12 · SDK 31',
  abis: 'arm64-v8a',
  memory: { rssMb: 2900, peakMb: 5400, availMb: 800, totalMb: 11000, thresholdMb: 400, low: false },
  storageFreeMb: 1000,
  storageTotalMb: 2000,
  permissions: { microfono: true, contactos: false },
  crashLog: '',
  sessionLog: '10ms start',
  prevSessionLog: '',
  appLog: '12:00:00 chat envio',
  prevAppLog: '',
  exits: [{ reason: 2, description: '', status: 9, timestamp: new Date(2026, 10, 28, 18, 26, 23).getTime(), rssKb: 2999296, pssKb: 1048576, importance: 400 }],
  logcat: 'W/ReactNativeJS: aviso',
};
const app: AppSnapshot = { app: 'PyroHorns 0.1.0 (abc)', cpu: 'CPU: 8', status: 'Batería 80 %', settings: { modo: 'general', profundo: false }, counts: { mensajes: 12 }, models: ['lfm3-1.7b (1.1 GB)'] };
check(parseFull(JSON.stringify(native))?.device === 'Marca Modelo' && parseFull('x') === null && parseFull(null) === null, 'lectura del informe nativo');
const report = formatFullReport(native, app, new Date(2026, 10, 29, 9, 5, 7));
check(report.includes('2026-11-29 09:05:07') && report.includes('PyroHorns 0.1.0 (abc)'), 'cabecera con fecha y versión');
check(report.includes('2026-11-28 18:26:23') && report.includes('en segundo plano') && report.includes('PSS 1024 MB'), 'cierre: hora local, dónde estaba y memoria');
check(report.includes('profundo=no') && report.includes('contactos=no') && report.includes('mensajes=12'), 'ajustes, permisos y cantidades');
check(report.includes('== Rastro del último cierre inesperado ==\n(vacío)'), 'las secciones vacías se dicen');
const dated = formatFullReport({ ...native, crashLog: 'SIGNAL 6', crashDate: new Date(2026, 10, 24, 8, 0, 0).getTime() }, app, new Date());
check(dated.includes('(guardado el 2026-11-24 08:00:00)'), 'el rastro de un cierre antiguo lleva su fecha');
check(report.includes('Sin conversaciones') && !report.includes('== Textos'), 'sin textos, sin sección');
const withTexts = formatFullReport({ ...native, texts: 'oido: hola' }, app, new Date());
check(withTexts.includes('porque activaste') && withTexts.includes('== Textos (interruptor «Incluir textos») ==\noido: hola'), 'con textos, se avisa arriba');
check(reportFileName(new Date(2026, 10, 29, 9, 5, 7)) === 'informe-2026-11-29_090507.txt', 'nombre del archivo');

const base = { searching: false, loading: false, thinkingWords: 0, writingWords: 0, seconds: 0 };
check(waitingText(base) === 'Leyendo tu pregunta…', 'al principio, la etapa real');
check(waitingText({ ...base, seconds: 2 }) === MUSINGS[0] && waitingText({ ...base, seconds: 4 }) === MUSINGS[1], 'luego, frases que cambian');
check(waitingText({ ...base, searching: true }) === 'Buscando en internet…' && waitingText({ ...base, loading: true, seconds: 30 }) === 'Cargando el modelo…', 'buscar y cargar se dicen');
check(waitingText({ ...base, writingWords: 40 }) === 'Escribiendo… 40 palabras', 'escribiendo, con las palabras');
check(MUSINGS.every((m) => !/verific|consult|p[aá]gina|fuente|internet|compar/i.test(m)), 'las frases no afirman que se comprueba nada');
done();
