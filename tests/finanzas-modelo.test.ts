import { modelPrompt, needsModel } from '@/lib/finanzas-modelo';
import { check, done } from './helpers';

const clear = 'Se ha realizado una compra por $12.990 en Tienda Uno con tu tarjeta.';
const odd = 'Hola. Se realizó un cargo en tu cuenta, revisa el detalle en la app del banco.';
const ad = 'Ganate un viaje: participa por un sorteo y obtén cargo cero este mes.';
check(needsModel(odd), 'un cargo sin monto legible pide al modelo');
check(!needsModel(ad), 'la publicidad no se manda al modelo');
check(!needsModel('Tu clave de acceso es 4821.'), 'lo que no es un movimiento no se manda');
void clear;
const prompt = modelPrompt(`Subject: Aviso\n\n${'x'.repeat(5000)}`, new Date(2026, 11, 14, 3, 5).getTime());
check(prompt.includes('2026-12-14 03:05') && prompt.length < 4200 && prompt.includes('contesta []'), 'orden con la fecha de llegada y tope de tamaño');
done();
