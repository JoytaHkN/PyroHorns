import { masLlena, parseUsoGo, planAgotado, planAgotadoAhora, reinicioEn } from '@/lib/opencode-uso';
import { check, done } from './helpers';

// Forma real de la respuesta de /zen/go/v1/usage (valores inventados).
const body = {
  usage: {
    rolling: { status: 'ok', percent: 0, resetsAt: '2027-01-01T10:45:05.144Z' },
    weekly: { status: 'ok', percent: 61, resetsAt: '2027-01-04T00:00:00.000Z' },
    monthly: { status: 'ok', percent: 30.4, resetsAt: '2027-01-31T03:06:24.000Z' },
  },
};
const uso = parseUsoGo(body)!;
check(uso.length === 3 && uso.map((u) => u.id).join() === 'rolling,weekly,monthly', 'las tres ventanas, en el orden de la página');
check(uso[0]!.nombre === 'Periodo de 5 horas' && uso[1]!.nombre === 'Semanal' && uso[2]!.nombre === 'Mensual', 'los nombres son los de la página');
check(uso[1]!.percent === 61 && uso[2]!.percent === 30, 'el porcentaje se redondea');
check(uso[0]!.reinicio === Date.parse('2027-01-01T10:45:05.144Z'), 'el reinicio es una fecha');
check(masLlena(uso)?.id === 'weekly', 'la más llena es la semanal');
check(!planAgotado(uso), 'con cupo, el plan sirve');
check(planAgotado(parseUsoGo({ usage: { weekly: { status: 'rate-limited', percent: 100, resetsAt: '2027-01-04T00:00:00Z' } } })), 'rate-limited agota el plan');
check(parseUsoGo({ usage: { monthly: { percent: 120 } } })![0]!.percent === 100, 'se recorta a 100');
check(parseUsoGo({}) === null && parseUsoGo(null) === null && parseUsoGo({ usage: {} }) === null, 'sin ventanas, null');
check(parseUsoGo({ usage: { weekly: { percent: 'x' } } }) === null, 'un porcentaje que no es número se ignora');
const ahora = Date.parse('2027-01-01T06:00:00Z');
check(reinicioEn(Date.parse('2027-01-04T00:00:00Z'), ahora) === '2 d 18 h', 'días y horas');
check(reinicioEn(Date.parse('2027-01-01T09:12:00Z'), ahora) === '3 h 12 min', 'horas y minutos');
check(reinicioEn(Date.parse('2027-01-01T06:45:00Z'), ahora) === '45 min', 'minutos');
check(reinicioEn(ahora - 5000, ahora) === 'ahora' && reinicioEn(null, ahora) === '', 'ya pasó o sin dato');
check(!planAgotadoAhora(), 'sin lectura previa no se adivina que el plan esté agotado');
done();
