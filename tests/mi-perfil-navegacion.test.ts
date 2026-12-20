import { existsSync, readFileSync } from 'node:fs';
import { check, done } from './helpers';

const read = (f: string) => readFileSync(`src/app/${f}`, 'utf8');
const routeOf = (r: string) => `src/app${r}.tsx`;
const PROFILE = ['mi-perfil', 'perfil-identidad', 'perfil-asistente', 'perfil-preferencias', 'perfil-privacidad'];

// Cada apartado tiene su pantalla y la pestaña «Perfil» se queda marcada dentro de todas.
check(PROFILE.every((f) => existsSync(`src/app/${f}.tsx`)), 'las cinco pantallas del perfil existen');
// (bottom-bar arrastra React Native: se lee su texto, no se importa)
const bar = readFileSync('src/components/bottom-bar.tsx', 'utf8');
const profileLine = bar.split('\n').find((l) => l.includes("return 'profile'")) ?? '';
const exploreLine = bar.split('\n').find((l) => l.includes("return 'explorar'")) ?? '';
check(PROFILE.every((f) => profileLine.includes(`'/${f}'`)) && profileLine.includes("'/settings'"), 'la pestaña Perfil queda activa en las cinco pantallas y en /settings');
check(exploreLine.includes("'/privacidad'") && !profileLine.includes("'/privacidad'"), '/privacidad sigue en Explorar');
check(bar.includes("route: '/mi-perfil'"), 'la pestaña Perfil abre Mi perfil');

// El centro enlaza a cada apartado y a la configuración general; ningún enlace del perfil apunta a una ruta que no existe.
const hub = read('mi-perfil.tsx');
for (const r of ['/perfil-identidad', '/perfil-asistente', '/perfil-preferencias', '/perfil-privacidad', '/settings']) check(hub.includes(`router.push('${r}')`), `el centro abre ${r}`);
const targets = PROFILE.flatMap((f) => [...read(`${f}.tsx`).matchAll(/(?:router\.push\(|pathname: )'(\/[\w-]+)'/g)].map((m) => m[1]!));
check(targets.length >= 8 && targets.every((t) => existsSync(routeOf(t))), `todos los enlaces del perfil existen (${[...new Set(targets)].join(', ')})`);

// Sin duplicados: Ajustes ya no enlaza «Mi perfil»; la huella vive en Privacidad; «Privacidad de mi información» no es /privacidad.
const settings = read('settings.tsx');
check(!settings.includes("'/mi-perfil'") && !settings.includes('AppLockItem'), 'Ajustes no duplica Mi perfil ni la huella');
check(settings.includes("router.push('/perfil-privacidad')"), 'Ajustes → Privacidad y datos enlaza a Privacidad de mi información (sin duplicar la huella)');
check(read('perfil-privacidad.tsx').includes('<AppLockItem />'), 'la huella está en Privacidad de mi información');
check(!read('perfil-privacidad.tsx').includes("'/privacidad'") && read('privacidad.tsx').includes('Privacidad'), '/privacidad queda independiente');
check(!hub.includes('ProfileSettings') && !PROFILE.some((f) => read(`${f}.tsx`).includes('profile-settings')), 'ya no hay un formulario compartido por dos pantallas');
check(read('perfil-identidad.tsx').includes('<IdentityForm />') && read('perfil-asistente.tsx').includes('<ContextForm />') && !read('perfil-asistente.tsx').includes('IdentityForm'), 'identidad y conocimiento usan formularios distintos');

// «Responder en voz alta» se queda en Ajustes → Voz, con acceso desde Preferencias.
check(settings.includes('Responder en voz alta') && read('perfil-preferencias.tsx').includes("section: 'voz'"), 'voz alta: en Ajustes, con acceso desde Preferencias');
check(settings.includes('useLocalSearchParams') && settings.includes('wanted ?? null'), 'Ajustes abre la sección que se le pide');
done();
