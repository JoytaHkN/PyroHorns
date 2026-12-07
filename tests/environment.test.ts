import { sharedProfile } from '@/lib/profile-private';
// Entorno del modelo: fecha, teléfono y lo que no sabe. Sin datos reales.
import { environmentText, dateText } from '@/lib/environment';
import { systemPrompt } from '@/lib/system-prompt';
import { check, done } from './helpers';

const now = new Date(2026, 11, 1, 9, 5);
check(dateText(now).startsWith('Hoy es martes 1 de diciembre de 2026 (') && !dateText(now).includes('09:05'), 'fecha local, sin la hora');
const env = environmentText(now, { device: 'Fabricante Modelo · Android 12', build: '0.1.0 · 1', voice: 'Canary' });
check(env.includes('Fabricante Modelo · Android 12') && env.includes('PyroHorns') && env.includes('No conoces la ubicación'), 'entorno con el teléfono y los límites');
check(systemPrompt('lfm3-1.7b', env).includes('Hoy es') && !systemPrompt('lfm3-1.7b').includes('Hoy es'), 'la instrucción lleva el entorno solo cuando se pasa');
check(env.length < 700, 'corto para modelos pequeños');
const withProfile = environmentText(now, { device: 'D', build: 'B', voice: 'Canary', profile: ['Me llamo Ana'] });
check(withProfile.includes('Me llamo Ana'), 'el perfil va en el entorno');
check(!env.includes('Me llamo'), 'sin perfil no aparece');
import { asksPlace } from '@/lib/place-ask';
check(asksPlace('¿dónde estoy?') && asksPlace('qué hay cerca de mí') && !asksPlace('dónde compro pan') && !asksPlace('qué es Linux'), 'solo se pide ubicación al preguntar por ella');
const shared = sharedProfile([{ id: '1', field: 'nombre', text: 'Ana' }, { id: '2', field: 'apellidos', text: 'Soto' }] as never);
check(shared.length === 1 && shared[0]!.endsWith('Ana Soto'), 'nombre y apellidos van en una sola línea');
check(sharedProfile([{ id: '1', field: 'nombre', text: 'Ana Soto' }, { id: '2', field: 'apellidos', text: 'Soto' }] as never)[0]!.endsWith(': Ana Soto'), 'sin duplicar el apellido');
done();
