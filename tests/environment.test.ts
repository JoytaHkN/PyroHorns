// Entorno del modelo: fecha, teléfono y lo que no sabe. Sin datos reales.
import { environmentText, clockText } from '@/lib/environment';
import { systemPrompt } from '@/lib/system-prompt';
import { check, done } from './helpers';

const now = new Date(2026, 11, 1, 9, 5);
check(clockText(now).startsWith('Hoy es martes 1 de diciembre de 2026, 09:05'), 'fecha y hora locales');
const env = environmentText(now, { device: 'Fabricante Modelo · Android 12', build: '0.1.0 · 1', voice: 'Canary' });
check(env.includes('Fabricante Modelo · Android 12') && env.includes('PyroHorns') && env.includes('No conoces la ubicación'), 'entorno con el teléfono y los límites');
check(systemPrompt('lfm3-1.7b', env).includes('Hoy es') && !systemPrompt('lfm3-1.7b').includes('Hoy es'), 'la instrucción lleva el entorno solo cuando se pasa');
check(env.length < 700, 'corto para modelos pequeños');
const withProfile = environmentText(now, { device: 'D', build: 'B', voice: 'Canary', profile: ['Me llamo Jonathan'], place: 'Ubicación aproximada: lat -33.45, lon -70.67' });
check(withProfile.includes('Me llamo Jonathan') && withProfile.includes('lat -33.45'), 'perfil y ubicación van en el entorno');
check(!env.includes('Me llamo') && !env.includes('lat '), 'sin perfil ni ubicación no aparecen');
import { asksPlace } from '@/lib/place-ask';
check(asksPlace('¿dónde estoy?') && asksPlace('qué hay cerca de mí') && !asksPlace('dónde compro pan') && !asksPlace('qué es Linux'), 'solo se pide ubicación al preguntar por ella');
done();
