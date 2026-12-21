import { isWakePhrase, runWakeLoop } from '@/lib/wake-word';
import { check, done } from './helpers';

check(isWakePhrase('Hola Pyro'), 'hola pyro');
check(isWakePhrase('oye, Pyro, ¿qué hora es?'), 'oye pyro con más texto');
check(isWakePhrase('hey piro'), 'variante oída');
check(!isWakePhrase('hola celia'), 'hola Celia no activa');
check(!isWakePhrase('el pyro se quemó'), 'sin saludo no activa');
check(!isWakePhrase(''), 'vacío no activa');

const heard = ['ruido', '', 'hola pyro', 'otra cosa'];
let i = 0;
let woke = 0;
let pauses: number[] = [];
const stats = await runWakeLoop({
  listen: async () => heard[i++]!,
  onWake: () => void woke++,
  active: () => i < heard.length,
  pause: async (ms) => void pauses.push(ms),
});
check(woke === 1 && stats.activaciones === 1 && stats.tramos === 4, 'cuenta tramos y una activación');
check(pauses.includes(20_000), 'tras activar deja el micrófono al orbe');
let boom = 0;
await runWakeLoop({ listen: async () => { if (boom++ < 1) throw new Error('mic'); return ''; }, onWake: () => {}, active: () => boom < 2, pause: async (ms) => void pauses.push(ms) });
check(pauses.includes(5_000), 'un error no mata el bucle');
done();
