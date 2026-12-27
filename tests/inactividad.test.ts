// P108: cierre automático por inactividad, topes del trabajo y aviso por trabajo al lado nativo.
import { keepWaiting, keepWorking, renewWork, setWorkService } from '@/lib/background';
import { AUTO_CLOSE_DEFAULT, AUTO_CLOSE_OPTIONS, AWAKE_CAP_MS, autoCloseText, decideIdle, holdDeadline, normalizeAutoClose, type IdleState } from '@/lib/inactividad';
import { check, done } from './helpers';

const MIN = 60_000;

// --- Opciones del ajuste ---
check(AUTO_CLOSE_DEFAULT === 20, 'por defecto, 20 minutos');
check(AUTO_CLOSE_OPTIONS.map((o) => o.id).join() === '15,20,30,0', 'opciones 15 / 20 / 30 / Nunca');
check(AUTO_CLOSE_OPTIONS.at(-1)?.label === 'Nunca', '0 se muestra como «Nunca»');
check(normalizeAutoClose(15) === 15 && normalizeAutoClose(0) === 0 && normalizeAutoClose('30') === 30, 'valores válidos se respetan');
check(normalizeAutoClose(45) === 20 && normalizeAutoClose(undefined) === 20 && normalizeAutoClose('x') === 20, 'lo desconocido vuelve a 20');
check(autoCloseText(0).startsWith('Nunca'), 'texto de «Nunca»');
check(autoCloseText(20).includes('20 min'), 'texto con los minutos');

// --- Decidir si se cierra ---
const base: IdleState = { minutes: 20, foreground: false, busy: false, backgroundAt: 1000, idleAt: 0, now: 1000 };
check(decideIdle({ ...base, minutes: 0, now: 1000 + 99 * MIN }).action === 'none', '«Nunca» no cierra');
check(decideIdle({ ...base, foreground: true, now: 1000 + 99 * MIN }).action === 'none', 'a la vista no cierra');
check(decideIdle({ ...base, busy: true, now: 1000 + 99 * MIN }).action === 'none', 'con algo en marcha no cierra');
check(decideIdle({ ...base, backgroundAt: 0, now: 99 * MIN }).action === 'none', 'si nunca pasó a segundo plano en esta sesión, no cierra');
const wait = decideIdle({ ...base, now: 1000 + 5 * MIN });
check(wait.action === 'wait' && wait.at === 1000 + 20 * MIN, 'antes del plazo espera hasta el minuto 20');
check(decideIdle({ ...base, now: 1000 + 20 * MIN }).action === 'close', 'al cumplirse el plazo, cierra');
const after = decideIdle({ ...base, idleAt: 1000 + 30 * MIN, now: 1000 + 35 * MIN });
check(after.action === 'wait' && after.at === 1000 + 50 * MIN, 'si algo terminó en segundo plano, el plazo cuenta desde ahí');
check(decideIdle({ ...base, minutes: 15, now: 1000 + 15 * MIN }).action === 'close', '15 minutos');

// --- Topes ---
check(holdDeadline(100, true, 5000) === 5100, 'maxMs manda');
check(holdDeadline(100, true) === 100 + AWAKE_CAP_MS, 'con la CPU despierta y sin maxMs, tope de 24 h');
check(holdDeadline(100, false) === 0, 'solo esperando (sin CPU) no tiene tope');

// --- Aviso por trabajo al lado nativo ---
const log: string[] = [];
setWorkService({
  start: () => log.push('start'),
  stop: () => log.push('stop'),
  hold: (key, label, _route, awake, maxMs) => log.push(`hold:${key}:${label}:${awake ? 'cpu' : 'espera'}:${maxMs}`),
  release: (key) => log.push(`release:${key}`),
});
const a = keepWorking('A', '', { notify: false, maxMs: 60_000 });
const b = keepWaiting('B');
check(log[0]?.startsWith('hold:') && log[0].endsWith(':A:cpu:60000'), 'cada trabajo se avisa con su tope');
check(log[1]?.endsWith(':B:espera:0'), 'esperar no pide CPU');
check(!log.includes('start') && !log.includes('stop'), 'con avisos por trabajo no se usa start/stop');
const keyA = log[0]!.split(':')[1];
log.length = 0;
renewWork();
check(log.length === 2 && log.every((l) => l.startsWith('hold:')), 'al volver se repone lo que sigue en marcha');
check(Number(log[0]!.split(':').at(-1)) <= 60_000, 'el tope renovado es lo que le faltaba');
log.length = 0;
a();
check(log.join() === `release:${keyA}`, 'al terminar se suelta solo ese');
a();
check(log.length === 1, 'soltar dos veces no cuenta');
b();
check(log.length === 2 && log[1]!.startsWith('release:'), 'se suelta la espera');
setWorkService(null);
done();
