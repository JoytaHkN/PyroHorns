// P55: lo que dice el asistente al crear una alarma (hora, mañana/tarde/noche, día). Sin datos reales.
import { alarmSpoken } from '@/lib/assistant/run';
import { check, done } from './helpers';

const now = new Date(2026, 11, 1, 9, 0); // martes 1 de diciembre, 09:00
check(alarmSpoken(7, 30, now, 'guardada') === 'Puse la alarma para mañana, a las 7:30 de la mañana.', '7:30 pasado: suena mañana por la mañana');
check(alarmSpoken(19, 0, now, 'guardada').includes('hoy, a las 7:00 de la tarde') === false && alarmSpoken(19, 0, now, 'guardada').includes('a las 7:00 de la tarde'), '19:00 de la tarde');
check(alarmSpoken(23, 15, now, 'guardada').includes('a las 11:15 de la noche'), 'noche');
check(alarmSpoken(12, 0, now, 'guardada').includes('a las 12:00 de la tarde'), 'mediodía');
check(alarmSpoken(7, 30, now, 'apagado').includes('Toca ✓') && !alarmSpoken(7, 30, now, 'apagado').startsWith('Puse'), 'sin control: no la da por puesta');
check(['sin_editor', 'sin_boton', 'no_cerro'].every((o) => alarmSpoken(7, 30, now, o as 'no_cerro').includes('no pude confirmarla')), 'si falla, lo dice');
done();
