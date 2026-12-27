// La reserva de presupuesto de un modelo de pago: se devuelve solo si falló antes de recibir nada.
import { reservationOutcome } from '@/lib/reserva-chat';
import { check, done } from './helpers';

check(reservationOutcome('error', false) === 'release', 'un error antes de recibir nada devuelve la reserva');
check(reservationOutcome('error', true) === 'settle', 'un error cuando ya llegó algo deja la reserva por conciliar');
check(reservationOutcome('done', true) === 'settle' && reservationOutcome('done', false) === 'settle', 'una respuesta completa se concilia');
check(reservationOutcome('stopped', false) === 'settle' && reservationOutcome('stopped', true) === 'settle', 'detener la respuesta no devuelve la reserva');
check(reservationOutcome(undefined, false) === 'settle', 'sin mensaje no se arriesga el presupuesto');
done();
