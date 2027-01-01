// P097: las cuentas de las barras, columnas y contadores que se mueven.
import { entre, llenado } from '@/lib/vivo';
import { check, done } from './helpers';

check(llenado(50) === 50 && llenado(-5) === 0 && llenado(140) === 100, 'una barra nunca pasa de 0 a 100');
check(llenado(Number.NaN) === 0 && llenado(Number.POSITIVE_INFINITY) === 0, 'lo que no es número cuenta como 0');
check(entre(0, 100, 0) === 0 && entre(0, 100, 1) === 100 && entre(0, 100, 0.5) === 50, 'el contador sale del valor de partida y llega al final');
check(entre(10, 20, 2) === 20 && entre(10, 20, -1) === 10, 'pasado el final o antes del inicio no se sale del rango');
check(entre(80, 20, 0.5) === 50, 'también baja');
done();
