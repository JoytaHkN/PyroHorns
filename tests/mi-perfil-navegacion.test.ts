import { existsSync, readFileSync } from 'node:fs';
import { HERRAMIENTAS } from '@/lib/herramientas';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

const read = (f: string) => readFileSync(`src/app/${f}`, 'utf8');
const routeOf = (r: string) => `src/app${r}.tsx`;
const PROFILE = ['mi-perfil', 'perfil-identidad', 'perfil-asistente', 'perfil-preferencias', 'perfil-privacidad'];

// Cada apartado tiene su pantalla y la pestaña «Perfil» se queda marcada dentro de todas.
check(PROFILE.every((f) => existsSync(`src/app/${f}.tsx`)), 'las cinco pantallas del perfil existen');
// La pestaña activa sale de `lib/tab-routing` (puro); la barra solo se lee como texto (arrastra React Native).
const bar = readFileSync('src/components/bottom-bar.tsx', 'utf8');
check(PROFILE.every((f) => tabIdFor(`/${f}`) === 'profile') && tabIdFor('/settings') === 'profile', 'la pestaña Perfil queda activa en las cinco pantallas y en /settings');
check(tabIdFor('/privacidad') === 'explorar', '/privacidad sigue en Explorar');
check(bar.includes("route: '/mi-perfil'"), 'la pestaña Perfil abre Mi perfil');

// ---- El menú: cada fila abre directamente lo que dice, sin pasar por un «Ajustes» general ----
const hub = read('mi-perfil.tsx');
const settings = read('settings.tsx');
const pushes = [...hub.matchAll(/router\.push\('(\/[\w-]+)'\)/g)].map((m) => m[1]!);
const sections = [...hub.matchAll(/openSection\('(\w+)'\)/g)].map((m) => m[1]!);
for (const r of ['/perfil-identidad', '/perfil-asistente', '/perfil-preferencias', '/perfil-privacidad']) check(pushes.includes(r), `el menú abre ${r}`);
check(!pushes.includes('/settings') && !hub.includes('Configuración general'), 'el menú ya no tiene la fila «Configuración general» (un segundo menú que repetía casi todo)');
const destinations = [...pushes, ...sections.map((s) => `/settings#${s}`)];
check(destinations.length >= 14 && new Set(destinations).size === destinations.length, `ninguna fila del menú repite destino (${destinations.length} filas)`);
const titles = [...hub.matchAll(/title="([^"]+)"/g)].map((m) => m[1]!);
check(new Set(titles).size === titles.length, 'ninguna fila del menú repite título');

// Cada página de configuración tiene su fila en el menú y cada fila de configuración apunta a una página que existe.
const keys = [...settings.matchAll(/\{ key: '(\w+)', title:/g)].map((m) => m[1]!);
check(keys.length === 6 && keys.every((k) => sections.includes(k)), `cada página de configuración tiene su fila en el menú (${keys.join(', ')})`);
check(sections.length > 0 && sections.every((s) => keys.includes(s)), 'cada fila de configuración del menú abre una página que existe');
check(settings.includes('useLocalSearchParams') && settings.includes('<Redirect href="/mi-perfil" />'), 'sin una sección válida, /settings vuelve al Perfil (no queda un Ajustes suelto)');
check(!settings.includes('Collapsible') && !settings.includes('Mascot'), 'las páginas de configuración no llevan menús desplegables ni cabecera de mascota: solo lo suyo');

// Todos los enlaces del perfil existen.
const targets = PROFILE.flatMap((f) => [...read(`${f}.tsx`).matchAll(/(?:router\.push\(|pathname: )'(\/[\w-]+)'/g)].map((m) => m[1]!));
check(targets.length >= 8 && targets.every((t) => existsSync(routeOf(t))), `todos los enlaces del perfil existen (${[...new Set(targets)].join(', ')})`);
const settingsTargets = [...settings.matchAll(/router\.push\('(\/[\w-]+)'\)/g)].map((m) => m[1]!);
check(settingsTargets.length >= 12 && settingsTargets.every((t) => existsSync(routeOf(t))), 'todos los enlaces de las páginas de configuración existen');

// ---- Sin vueltas: ninguna fila te manda a otra pantalla a cambiar lo que dice ----
check(![...PROFILE, 'settings'].some((f) => /se cambia en|Perfil →/i.test(read(`${f}.tsx`))), 'ninguna pantalla manda a otra con «se cambia en… / Perfil →»');
check(!read('perfil-preferencias.tsx').includes("'/settings'") && read('perfil-preferencias.tsx').includes('setVoiceReply(!voiceReply)'), '«Responder en voz alta» se cambia en Preferencias, sin salir a otra pantalla');
check(read('perfil-preferencias.tsx').includes('setProcessLog(!processLog)') && read('perfil-preferencias.tsx').includes("router.push('/search')"), 'la bitácora de proceso y la búsqueda en internet están en Preferencias');
check(settings.includes('setVoiceReply(!voiceReply)'), '«Responder en voz alta» sigue también en Voz y dictado');

// Contraseña de copia: se cambia en Privacidad de mi información, con su cuadro, sin dar la vuelta por Ajustes.
const privacy = read('perfil-privacidad.tsx');
check(privacy.includes('<BackupPasswordItem />') && !privacy.includes("'/settings'") && !settings.includes('BackupPasswordDialog'), 'la contraseña de copia abre su cuadro en Privacidad de mi información');
const dialog = readFileSync('src/components/backup-password.tsx', 'utf8');
check(dialog.includes('export function BackupPasswordItem') && dialog.includes('backupSupported') && dialog.includes('setBackupPassword') && dialog.includes('clearBackupPassword'), 'el cuadro de la copia crea, cambia y quita la contraseña, y solo sale si el teléfono la admite');
check(privacy.includes('removeAll()') && privacy.includes('Borrar todas las conversaciones'), '«Borrar todas las conversaciones» está en Privacidad de mi información, con su confirmación');
check(!settings.includes('removeAll'), 'ya no hay dos sitios para borrar conversaciones');

// Sin duplicados: la huella vive en Privacidad; «Privacidad de mi información» no es /privacidad.
check(!settings.includes('AppLockItem'), 'las páginas de configuración no duplican la huella');
check(read('perfil-privacidad.tsx').includes('<AppLockItem />'), 'la huella está en Privacidad de mi información');
check(!read('perfil-privacidad.tsx').includes("'/privacidad'") && read('privacidad.tsx').includes('Privacidad'), '/privacidad queda independiente');
check(!hub.includes('ProfileSettings') && !PROFILE.some((f) => read(`${f}.tsx`).includes('profile-settings')), 'ya no hay un formulario compartido por dos pantallas');
check(read('perfil-identidad.tsx').includes('<IdentityForm />') && read('perfil-asistente.tsx').includes('<ContextForm />') && !read('perfil-asistente.tsx').includes('IdentityForm'), 'identidad y conocimiento usan formularios distintos');

// Cada fila dice la verdad: «Borrar mis datos» no borra nada del teléfono, redacta solicitudes a empresas.
const eraseRow = hub.split('\n').find((l) => l.includes("'/borrar-datos'")) ?? '';
check(eraseRow.includes('internet') && !/conversaciones|notas|archivos/i.test(eraseRow), 'la fila de «Borrar mis datos en internet» no promete borrar chats ni notas del teléfono');
check(read('borrar-datos.tsx').includes('title="Borrar mis datos en internet"'), 'la pantalla de solicitudes de borrado se llama como su fila');
const agentsRow = hub.split('\n').find((l) => l.includes("openSection('agentes')")) ?? '';
check(agentsRow.includes('Agentes del Taller'), 'la fila «Agentes del Taller» existe (lo que reúne su página lo vigila la prueba de abajo; desde P097 las filas llevan solo el nombre)');

// «Inicio de sesión» (la cuenta) no está escondido bajo «Acerca de».
check(!hub.includes('Acerca de') && hub.indexOf("'/inicio-sesion'") > 0 && hub.indexOf("'/inicio-sesion'") < hub.indexOf("openSection('aspecto')"), '«Inicio de sesión» va arriba, antes de la apariencia, y ya no cuelga de «Acerca de»');
check(hub.includes('APP_BUILD'), 'el menú muestra la versión de la app (antes solo se veía en Ajustes)');

// Lo de sistema vive en «Segundo plano y diagnóstico», no dentro de Voz ni de Asistente.
const body = (name: string) => {
  const i = settings.indexOf(`function ${name}(`);
  const rest = settings.slice(i + 1);
  const next = rest.search(/\nfunction |\nexport default function /);
  return settings.slice(i, next < 0 ? undefined : i + 1 + next);
};
const system = body('Sistema');
check(system.includes('<AutoCloseControl />') && system.includes('<BatteryControl />') && system.includes("openBackgroundSettings('startup')") && system.includes("'/diagnostico'") && system.includes("'/benchmark'"), 'Segundo plano y diagnóstico reúne el cierre automático, la batería, el segundo plano, el diagnóstico y el rendimiento');
check(!body('Voz').includes('AutoCloseControl') && !body('Voz').includes('Battery') && !body('Asistente').includes('AutoCloseControl') && !body('Asistente').includes('Battery'), 'ni Voz ni Asistente llevan ajustes de batería o cierre automático');
check(!body('AssistantControl').includes('requestIgnoreBatteryOptimizations'), 'la batería ya no se pide en dos filas distintas');
check(body('Asistente').includes("'/rutinas'") && body('Asistente').includes("'/tareas'") && body('Asistente').includes("'/defaults'") && body('Asistente').includes('<AlarmControl />'), 'Asistente y automatización reúne rutinas, tareas, apps predeterminadas y alarmas');
check(['/elegir-agente', '/agentes-cli', '/metodologia', '/opencode-proveedores', '/servidores-modelos', '/mcp-servidores', '/mis-repos'].every((r) => body('Agentes').includes(`'${r}'`)), 'Agentes del Taller reúne todas sus pantallas');

// ---- Nada se perdió: todo lo que antes colgaba de Ajustes se alcanza desde el Perfil o desde Explorar ----
const reachable = new Set([...PROFILE, 'settings'].flatMap((f) => [...read(`${f}.tsx`).matchAll(/'(\/[\w-]+)'/g)].map((m) => m[1]!)));
const fromProfile = ['/inicio-sesion', '/cloud', '/vpn', '/borrar-datos', '/perfil-privacidad', '/modos', '/search', '/aprendizaje', '/rutinas', '/tareas', '/defaults', '/diagnostico', '/benchmark', '/elegir-agente', '/agentes-cli', '/metodologia', '/opencode-proveedores', '/servidores-modelos', '/mcp-servidores', '/mis-repos'];
check(fromProfile.every((r) => reachable.has(r)), `se llega desde el Perfil a ${fromProfile.length} pantallas (${fromProfile.filter((r) => !reachable.has(r)).join(', ') || 'ninguna se perdió'})`);
const explorar = new Set(HERRAMIENTAS.map((h) => h.ruta));
const inExplorar = ['/models', '/documentos', '/auditoria', '/modos', '/search', '/aprendizaje', '/servidores-modelos', '/metodologia', '/cloud', '/vpn'];
check(inExplorar.every((r) => explorar.has(r)), 'Modelos, Documentos, Auditoría y los demás que ya no cuelgan del Perfil siguen en Explorar');
done();
