// Actualización automática de Finanzas: qué ventana se pide, cuándo no, y cómo avanza.
import { authProblem, CHUNK, MIN_GAP, OVERLAP, after, lastText, logLine, nextWindow, windowText, yearStart, type Entry } from '@/lib/finanzas-auto';
import { check, done } from './helpers';

const now = new Date(2026, 11, 14, 3, 10).getTime();
const fresh = { coveredUntil: 0, lastTry: 0, failures: 0 };

check(new Date(yearStart(now)).getFullYear() === 2026 && new Date(yearStart(now)).getMonth() === 0, 'el año completo empieza el 1 de enero');
check(new Date(yearStart(new Date(2026, 0, 20).getTime())).getFullYear() === 2025, 'en enero se mira también el año anterior');

const first = nextWindow(fresh, now)!;
check(first.full && first.from === yearStart(now) && first.to === first.from + CHUNK && first.more, 'la primera vez pide el primer mes del año');
let p = after(fresh, first, true, now);
check(p.coveredUntil === first.to && p.failures === 0, 'un éxito avanza hasta donde se pidió');
let w = nextWindow(p, now + MIN_GAP)!;
check(w.from === first.to - OVERLAP && w.full === false, 'sigue un día antes de donde quedó (correos que llegan tarde)');
// Recorre todo el año hasta alcanzar «ahora».
let steps = 1;
let t = now + MIN_GAP;
while (w.more) {
  p = after(p, w, true, t);
  t += MIN_GAP;
  w = nextWindow(p, t)!;
  steps++;
  if (steps > 20) break;
}
check(steps >= 11 && steps <= 13 && w.to === t && !w.more, 'el año completo se pide de a un mes y termina en el presente');
p = after(p, w, true, t);
check(nextWindow(p, t + 60_000) === null, 'abrir la app otra vez enseguida no pide nada');
const later = nextWindow(p, t + 5 * 3_600_000)!;
check(later.from === w.to - OVERLAP && later.to === t + 5 * 3_600_000 && !later.full && !later.more, 'más tarde pide solo lo que falta');

// Fallos
const failed = after(fresh, first, false, now);
check(failed.coveredUntil === 0 && failed.failures === 1, 'un fallo no avanza');
let q = failed;
for (let i = 0; i < 2; i++) q = after(q, first, false, now);
check(q.failures === 3 && nextWindow(q, now + 3_600_000) === null && nextWindow(q, now + 7 * 3_600_000) !== null, 'tras 3 fallos espera 6 horas');
check(nextWindow(q, now + 1000, true) !== null, 'el botón manual no espera');
check(nextWindow({ coveredUntil: now + 2 * 86_400_000, lastTry: 0, failures: 0 }, now) === null, 'con el reloj atrasado no pide nada raro');

check(windowText(new Date(2026, 0, 1).getTime(), new Date(2026, 1, 1).getTime(), now).startsWith('desde el 1 de enero de 2026 hasta el 1 de febrero de 2026'), 'texto de la ventana');
check(windowText(now - 86_400_000, now, now).includes('a las 03:10'), 'si termina ahora, con la hora');

const entry: Entry = { at: now, from: now - 86_400_000, to: now, agent: 'claude', added: 5, ok: true, auto: true };
check(logLine(entry).includes('5 nuevos') && !logLine(entry).includes('a mano') && logLine({ ...entry, auto: false }).includes('a mano') && logLine({ ...entry, ok: false, note: 'sin sesión' }).includes('falló: sin sesión'), 'línea del registro');
check(lastText([{ ...entry, ok: false }], now) === '' && lastText([entry], now + 5 * 60_000) === 'Actualizado hace 5 min · 5 nuevos' && lastText([{ ...entry, added: 0 }], now + 3 * 3_600_000) === 'Actualizado hace 3 h', 'texto del título');
check(authProblem('Invalid API key · Please run /login') && authProblem('Claude AI usage limit reached') && authProblem('Your credit balance is too low') && !authProblem('Listo: escribí 12 movimientos'), 'detecta falta de sesión, plan o cupo');
done();
