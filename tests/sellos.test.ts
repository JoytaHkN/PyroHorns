import { clampStamp, moveStamp, newStamp, resizeStamp, sealName, startWidth, stampHeight, toNative, type Seal } from '@/lib/sellos';
import { check, done } from './helpers';

const firma: Seal = { id: 'a', name: 'Mi firma', kind: 'firma', path: '/s/a.png', w: 800, h: 300, at: 1 };
const huella: Seal = { id: 'b', name: 'Mi huella', kind: 'huella', path: '/s/b.png', w: 400, h: 500, at: 2 };
const st = newStamp(firma);
check(st.w === startWidth('firma') && st.aspect === 300 / 800 && st.x === 0.5 && st.y === 0.78 && newStamp(huella).w < st.w, 'sello nuevo: ancho según sea firma o huella');
check(moveStamp(st, 0.9, 0.9).x === 1 && moveStamp(st, -2, -2).y === 0 && moveStamp(st, 0.1, 0).x === 0.6, 'moverlo sin salir de la página');
check(resizeStamp(st, 100).w === 0.9 && resizeStamp(st, 0.001).w === 0.05 && Math.abs(resizeStamp(st, 1.25).w - 0.4) < 1e-9, 'tamaño con límites');
check(clampStamp({ ...st, w: 5, x: -1 }).w === 0.9 && clampStamp({ ...st, x: -1 }).x === 0, 'ajustar un sello fuera de rango');
check(Math.abs(stampHeight({ ...st, w: 0.4 }, 1.4) - (0.4 * 0.375) / 1.4) < 1e-9, 'alto del sello como fracción de la página');
check(JSON.stringify(toNative([st])) === JSON.stringify([{ seal: '/s/a.png', x: 0.5, y: 0.78, w: 0.32 }]), 'lo que recibe el procesador nativo');
check(sealName('firma', []) === 'Mi firma' && sealName('firma', [firma]) === 'Mi firma 2' && sealName('huella', [firma]) === 'Mi huella', 'nombres');
done();
