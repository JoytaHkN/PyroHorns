// Compartir con PyroHorns (un enlace de video de Instagram) se recoge al instante aunque corra un comando largo de Linux, y con la app
// cerrada no se pierde detrás de la intro.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { incomingScreen, introPassed, parseIncoming } from '@/lib/incoming-parse';
import { check, done } from './helpers';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const dir = 'modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama';
const terminal = read(`${dir}/PyroHornsTerminal.kt`);
const llama = read(`${dir}/PyroHornsLlamaModule.kt`);
const line = (src: string, name: string) => src.split('\n').find((l) => l.includes(`AsyncFunction("${name}")`)) ?? '';

// 1. Expo atiende todas las funciones asíncronas en un solo hilo: lo que espera a Linux (hasta 15 min) va en el suyo.
// `linuxRun` va en su propio pool (las órdenes sueltas no se esperan entre sí); las demás, en el hilo único de Linux.
const linuxLane = (name: string) => (name === 'linuxRun' ? '.runOnQueue(PyroHornsThreads.linuxRun)' : '.runOnQueue(linuxQueue)');
for (const name of ['linuxRun', 'linuxInstall', 'agentStart', 'openCodeStart']) {
  check(line(terminal, name).trimEnd().endsWith(linuxLane(name)), `${name} corre en un hilo de Linux, no en el de todas`);
}
check(/Executors\.newSingleThreadExecutor/.test(terminal), 'el hilo de Linux es uno solo: sus comandos siguen uno tras otro, como antes');
check(/OnDestroy \{\s*linuxQueue\.cancel\(\)\s*linuxThread\.close\(\)/.test(terminal), 'el hilo de Linux se cierra con el módulo');
const waitsForLinux = /PyroHornsLinux\.(run|install)\(|PyroHornsAgent\.start\(|PyroHornsOpenCode\.start\(/;
const offenders = readdirSync(dir)
  .filter((f) => f.endsWith('.kt'))
  .flatMap((f) => read(`${dir}/${f}`).split('\n').map((l) => [f, l] as const))
  .filter(([, l]) => l.includes('AsyncFunction(') && waitsForLinux.test(l) && !l.includes('.runOnQueue(linuxQueue)') && !l.includes('.runOnQueue(PyroHornsThreads.linuxRun)'));
check(offenders.length === 0, `ninguna otra función asíncrona espera a Linux en el hilo de todas${offenders.length ? `: ${offenders.map(([f]) => f).join(', ')}` : ''}`);
check(/AsyncFunction\("takeIncoming"\) Coroutine \{[\s\S]{0,200}?withContext\(Dispatchers\.IO\)/.test(llama), 'recoger lo compartido lee fuera del hilo de todas');

// 2. Cada cosa recibida abre su pantalla; un enlace compartido va directo a descargarlo (automático) y el texto sin enlace, a una nota nueva (sin guardar, S11).
const link = parseIncoming('{"kind":"share","text":"https://www.instagram.com/reel/ejemplo/"}');
const linkScreen = link && incomingScreen(link, false, 1);
check(link !== null && linkScreen?.pathname === '/descargar-videos' && linkScreen?.params.url === 'https://www.instagram.com/reel/ejemplo/', 'un enlace compartido abre la descarga y pasa el enlace');
const created = parseIncoming('{"kind":"create","text":"idea"}');
const createdScreen = created && incomingScreen(created, false, 1);
check(created !== null && createdScreen?.pathname === '/note' && createdScreen?.params.incoming === 'create', 'texto sin enlace abre una nota');
check(link !== null && incomingScreen(link, true, 7)?.pathname === '/finanzas' && incomingScreen(link, true, 7)?.params.t === '7', 'un aviso de banco va a Finanzas (antes que el enlace)');
const torrent = parseIncoming('{"kind":"torrent","text":"magnet:?xt=urn:btih:ejemplo"}');
check(torrent !== null && incomingScreen(torrent, false, 1)?.pathname === '/torrents', 'el torrent va a Torrents');
const media = parseIncoming('{"kind":"media","text":"file:///cache/ejemplo.mp4"}');
check(media !== null && incomingScreen(media, false, 1)?.pathname === '/transcribir', 'el audio o video va a transcribir');
const calendar = parseIncoming('{"kind":"calendar","text":"{}"}');
check(calendar !== null && incomingScreen(calendar, false, 1)?.pathname === '/calendario', 'la orden de calendario va al calendario');
const image = parseIncoming('{"kind":"image","text":"/cache/ejemplo.jpg"}');
const ics = parseIncoming('{"kind":"ics","text":"BEGIN:VCALENDAR"}');
check(image !== null && ics !== null && incomingScreen(image, false, 1) === null && incomingScreen(ics, false, 1) === null, 'la imagen y el .ics no abren pantalla aquí');

// 3. Con la intro en pantalla, todo lo que abre una pantalla queda anotado (si no, la intro lo reemplazaba con el chat).
const intake = read('src/lib/incoming.ts');
check(
  /if \(useIncoming\.getState\(\)\.introDone\) router\.push\(screen\);\s*else useIncoming\.setState\(\{ landing: screen \}\);/.test(intake),
  'lo recibido espera a que termine la intro',
);
check((intake.match(/router\.push\(/g) ?? []).length === 2 && intake.includes("router.push('/events')"), 'ninguna otra pantalla se abre sin esperar (la agenda, solo tras confirmar)');
const hero = read('src/app/index.tsx');
check(/router\.replace\('\/chat'\);[\s\S]{0,200}if \(landing\) router\.push\(landing\);/.test(hero), 'al terminar la intro, lo anotado se abre encima del chat');

// 4. Si la app arrancó en otra pantalla (enlace pyrohorns:// con la app cerrada) no hay intro que esperar.
check(introPassed(false, '/chat') && introPassed(true, '/') && !introPassed(false, '/'), 'sin intro en pantalla, lo recibido no espera');
const layout = read('src/app/_layout.tsx');
check(/if \(introDone \|\| !introPassed\(false, pathname\)\) return;\s*useIncoming\.setState\(\{ introDone: true, landing: null \}\);\s*if \(landing\) router\.push\(landing\);/.test(layout), 'al arrancar fuera de la intro se abre la puerta (y lo anotado, si había)');

done();
