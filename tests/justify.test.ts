// A la izquierda por defecto; justificado solo si se pide, nunca en código ni en Android 14 o anterior (recorta el borde derecho).
import { JUSTIFY_MIN_ANDROID_API, justified } from '@/theme/justify';
import { fonts } from '@/theme/tokens';
import { check, done } from './helpers';

const a15 = { os: 'android', version: 35 };
const a14 = { os: 'android', version: 34 };

check(!justified({ ...a15 }) && !justified({ weight: 'regular', ...a15 }) && !justified({ weight: 'bold', ...a15 }), 'sin pedirlo, a la izquierda (también en Android 15)');
check(justified({ justify: true, ...a15 }) && justified({ justify: true, weight: 'semibold', fontFamily: fonts.uiBold, ...a15 }), 'pedido, se justifica en Android 15 o posterior');
check(JUSTIFY_MIN_ANDROID_API === 35, 'el límite es Android 15 (API 35): antes, DynamicLayout no dibuja la justificación');
for (const v of [26, 29, 33, 34, '34']) check(!justified({ justify: true, os: 'android', version: v }), `pedido pero Android API ${v}: a la izquierda (si no, se corta el borde)`);
check(justified({ justify: true, os: 'android', version: '35' }), 'la versión puede venir como texto');
check(!justified({ justify: true, os: 'android', version: 'x' }), 'una versión ilegible no se justifica');
check(justified({ justify: true, os: 'ios', version: '17.0' }), 'fuera de Android se respeta el pedido');
check(!justified({ justify: true, weight: 'mono', ...a15 }), 'el código (weight mono) nunca');
check(!justified({ justify: true, weight: 'regular', fontFamily: fonts.mono, ...a15 }), 'ni la letra monoespaciada puesta a mano');
check(!justified({ justify: true, ...a14 }) && !justified({ ...a14 }), 'Android 14: nunca');
done();
