// P97: lógica de las casillas de pantalla automáticas.
import { commandMenuShown, copyNextToMessage, mascotClearOfBar, notesBelowTermux } from '@/lib/selftest/measure';
import { check, done } from './helpers';

const n = (t: string, x: number, y: number, w = 100, h = 40) => ({ t, x, y, w, h });
check(commandMenuShown([n('Comando @llamar: llama a un contacto', 0, 900)]) && !commandMenuShown([n('Mensaje', 0, 900)]), '11: menú «@»');
check(mascotClearOfBar([n('PyroHorns', 400, 300, 200, 200), n('Mensaje', 0, 900, 1000, 60)]) === true, '29: mascota lejos de la barra');
check(mascotClearOfBar([n('PyroHorns', 400, 880, 200, 200), n('Mensaje', 0, 900, 1000, 60)]) === false, '29: mascota encima de la barra');
check(notesBelowTermux([n('Termux', 0, 500), n('Notas', 0, 560)]) === true && notesBelowTermux([n('Notas', 0, 400), n('Termux', 0, 500)]) === false, '32: Notas bajo Termux');
check(copyNextToMessage([n('Prueba de la Autoprueba', 300, 400, 600, 60), n('Copiar mensaje', 200, 470, 40, 40)], 'Prueba de la') === true, '45: copiar junto al mensaje');
check(copyNextToMessage([n('Prueba de la Autoprueba', 300, 400, 600, 60), n('Copiar mensaje', 200, 1400, 40, 40)], 'Prueba de la') === false, '45: copiar lejos');
done();
