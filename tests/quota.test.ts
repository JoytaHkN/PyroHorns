import { quotaStop, rejectedBy, resumeAt, RESUME_MARGIN } from '@/lib/claude-usage';
import { dueResumes } from '@/lib/quota-due';
import { check, done } from './helpers';

const now = 1_800_000_000_000;
const later = now / 1000 + 3600;
// Formas del esquema de Claude Code 2.1.330 (no se ha podido agotar un cupo real para probarlas).
const rejected = rejectedBy({ status: 'rejected', resetsAt: later, rateLimitType: 'five_hour' }, now)!;
check(rejected.resetsAt === later && !rejected.weekly, 'aviso rechazado con su hora');
check(rejectedBy({ status: 'allowed_warning', resetsAt: later }, now) === null && rejectedBy({ status: 'rejected', resetsAt: later, rateLimitType: 'overage' }, now) === null && rejectedBy({ status: 'rejected', resetsAt: later, isUsingOverage: true }, now) === null, 'avisar o usar créditos no detiene');
check(quotaStop({ is_error: true, result: "You've hit your session limit · resets 6pm" }, rejected, null, now)?.resetsAt === later, 'respuesta cerrada por el cupo');
check(quotaStop({ is_error: false }, rejected, null, now) === null, 'si terminó bien no hay pausa');
check(quotaStop({ is_error: true, result: "You've hit your monthly spend limit." }, rejected, null, now) === null, 'el tope de gasto no vuelve esperando');
const limits = { fiveHour: { percent: 100, resetsAt: later }, week: { percent: 40, resetsAt: later + 9999 }, at: now };
check(quotaStop({ is_error: true, api_error_status: 429, result: 'x' }, null, limits, now)?.resetsAt === later, 'sin aviso previo, la ventana llena');
check(quotaStop({ is_error: true, api_error_status: 429 }, null, { fiveHour: { percent: 20, resetsAt: later }, at: now }, now) === null, 'un 429 pasajero no pausa');
check(quotaStop({ is_error: true, result: 'Falló la compilación' }, null, limits, now) === null, 'otros errores tampoco');
const p = { resetsAt: later, weekly: false, authorized: true, share: true };
check(dueResumes({ a: p, b: { ...p, authorized: false } }, resumeAt(p)).map((x) => x.path).join() === 'a' && dueResumes({ a: p }, later * 1000 + RESUME_MARGIN - 1).length === 0, 'solo las autorizadas y cumplida la hora');
done();
