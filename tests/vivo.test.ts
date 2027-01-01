// P097: las cuentas de las barras, columnas y contadores que se mueven.
import { cruzaMeta, entre, estadoMascota, estadoMeta, llenado, terminoBien } from '@/lib/vivo';
import { check, done } from './helpers';

check(llenado(50) === 50 && llenado(-5) === 0 && llenado(140) === 100, 'una barra nunca pasa de 0 a 100');
check(llenado(Number.NaN) === 0 && llenado(Number.POSITIVE_INFINITY) === 0, 'lo que no es número cuenta como 0');
check(entre(0, 100, 0) === 0 && entre(0, 100, 1) === 100 && entre(0, 100, 0.5) === 50, 'el contador sale del valor de partida y llega al final');
check(entre(10, 20, 2) === 20 && entre(10, 20, -1) === 10, 'pasado el final o antes del inicio no se sale del rango');
check(entre(80, 20, 0.5) === 50, 'también baja');
check(estadoMeta(0) === 'vacio' && estadoMeta(40) === 'curso' && estadoMeta(100) === 'completo' && estadoMeta(250) === 'completo', 'el estado de una meta: vacío, en curso, completo');
check(estadoMeta(60, true) === 'error' && estadoMeta(Number.NaN) === 'vacio', 'con fallo manda el error; lo que no es número está vacío');
check(cruzaMeta(90, 100) && cruzaMeta(0, 100), 'al llegar a 100 se celebra');
check(!cruzaMeta(null, 100) && !cruzaMeta(100, 100) && !cruzaMeta(40, 80), 'abrir con la meta cumplida, o quedarse en 100, no celebra');
check(estadoMascota({}) === 'reposo' && estadoMascota({ trabajando: true }) === 'trabajando' && estadoMascota({ trabajando: true, error: true }) === 'error', 'la mascota: reposo, trabajando y error (el error manda)');
check(terminoBien('trabajando', 'reposo') && !terminoBien(null, 'reposo') && !terminoBien('trabajando', 'error') && !terminoBien('reposo', 'reposo'), '✓ solo al pasar de trabajar a descansar');
done();
