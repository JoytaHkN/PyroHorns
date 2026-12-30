// El icono de PyroHorns (P039, opción G «Dos cuernos y llama») en el mosaico de ajustes rápidos, el atajo «Hablar» y las
// notificaciones: un vector blanco (Android pinta en blanco los iconos pequeños) y ninguna notificación con el icono de la app
// a color (sale como una mancha) ni con el de sincronizar del sistema.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

const base = 'modules/pyrohorns-llama/android/src/main';
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const kt = readdirSync(join(process.cwd(), base, 'java/expo/modules/pyrohornsllama')).filter((f) => f.endsWith('.kt'));
const fuentes = kt.map((f) => read(`${base}/java/expo/modules/pyrohornsllama/${f}`)).join('\n');

const icono = read(`${base}/res/drawable/pyrohorns_icono.xml`);
check((icono.match(/<path/g) ?? []).length === 3, 'el icono tiene los dos cuernos y la llama');
check(!/fillColor="#(?!FFFFFF)/.test(icono), 'el icono es solo blanco');
check(read(`${base}/AndroidManifest.xml`).includes('@drawable/pyrohorns_icono'), 'el mosaico de ajustes rápidos usa el icono');
check(!/\bpyrohorns_orb\b/.test(fuentes), 'ya no queda el orbe viejo');
check(fuentes.includes('createWithResource(context, R.drawable.pyrohorns_icono)'), 'el atajo «Hablar» usa el icono');
check(!fuentes.includes('setSmallIcon(context.applicationInfo.icon)'), 'ninguna notificación usa el icono a color de la app');
check(!fuentes.includes('stat_notify_sync'), 'el trabajo en segundo plano usa el icono de PyroHorns');
done();
