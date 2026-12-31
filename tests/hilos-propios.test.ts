// Cada función nativa asíncrona corre en su propio hilo o cola con nombre: ninguna se queda en el hilo único de Expo,
// sin romper el orden de las que comparten estado (Linux, modelo, audio, OCR, voz, calendario, contactos…).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

const dir = 'modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama';
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const files = readdirSync(join(process.cwd(), dir)).filter((f) => f.endsWith('.kt'));

interface Call {
  name: string;
  queue: string | null;
  body: string;
}

/** Extrae cada AsyncFunction y la cola que le pusieron justo después del cuerpo, saltando cadenas y comentarios. */
function asyncCalls(src: string): Call[] {
  const out: Call[] = [];
  const re = /AsyncFunction\("([^"]+)"\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const start = m.index;
    const open = src.indexOf('{', m.index + m[0].length);
    let depth = 0;
    let end = -1;
    for (let i = open; i < src.length; i++) {
      const c = src[i];
      if (c === '"') {
        i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\') i++;
          i++;
        }
      } else if (c === '/' && src[i + 1] === '/') {
        const nl = src.indexOf('\n', i);
        i = nl < 0 ? src.length : nl;
      } else if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    // El hilo propio va después del cuerpo de la función: pegado a la misma línea (una sola línea)
    // o en la siguiente línea (forma val: `xFn.runOnQueue(...)`).
    const after = src.slice(end, end + 200);
    const q = after.match(/\.runOnQueue\(([^)]+)\)/);
    out.push({ name: m[1] ?? '', queue: q ? (q[1] ?? '').trim() : null, body: src.slice(start, end) });
  }
  return out;
}

const all = files.flatMap((f) => asyncCalls(read(`${dir}/${f}`)).map((c) => ({ ...c, file: f })));
const byName = new Map(all.map((c) => [c.name, c]));
const queue = (name: string) => byName.get(name)?.queue ?? '';

// 1. Ninguna función nativa asíncrona en el hilo compartido de Expo (expo.modules.AsyncFunctionQueue).
const sinCola = all.filter((c) => c.queue === null);
check(
  sinCola.length === 0,
  `todas las AsyncFunction tienen hilo propio o cola con nombre${sinCola.length ? ` (faltan ${sinCola.length}: ${sinCola.slice(0, 8).map((c) => c.name).join(', ')}…)` : ''}`,
);
check(all.length >= 90, `se revisan todas las funciones asíncronas (${all.length})`);

// 2. Lo urgente no espera detrás de lo largo, y las copias de archivos tampoco bloquean a nadie.
check(queue('takeIncoming') === 'PyroHornsThreads.intake', 'recoger lo compartido va en su cola rápida');
check(queue('recentNotifications') === 'PyroHornsThreads.intake', 'leer notificaciones va en la misma cola rápida');
check(queue('shareFile') === 'PyroHornsThreads.files', 'copiar un archivo para compartirlo no ocupa el hilo de nadie más');
check(queue('downloadFile') !== queue('takeIncoming') && queue('imageGenerate') !== queue('takeIncoming'), 'descargar y generar imágenes no retrasan lo compartido');
check(queue('agentStart') === 'linuxQueue' && queue('openCodeStart') === 'linuxQueue' && queue('linuxInstall') === 'linuxQueue', 'arrancar agentes, OpenCode e instalar Linux conservan su hilo único');
check(queue('linuxRun') === 'PyroHornsThreads.linuxRun', 'las órdenes sueltas de Linux van en su pool: la actualización de Finanzas no hace esperar a las demás');
// Ya no hay fila entre órdenes de Linux: el botón de Finanzas y la actualización automática (misma carpeta) se turnan con un candado.
const mas = read('src/components/finanzas/mas.tsx');
const sync = read('src/lib/finanzas-sync.ts');
check(/if \(!claimFetch\(\)\)/.test(mas) && /finally \{\s*releaseFetch\(\);/.test(mas) && /export function claimFetch\(\): boolean \{\s*if \(running\) return false;/.test(sync), 'Finanzas no corre dos búsquedas a la vez sobre la misma carpeta');

// 3. Compatibilidades: las funciones que comparten estado siguen una tras otra en el mismo hilo.
const groups: Record<string, string[]> = {
  audio: ['audioOpen', 'audioChunk', 'audioClose'],
  ocr: ['ocrImage', 'ocrPage', 'pdfPageTexts', 'ocrClose'],
  model: ['loadModel', 'generate', 'warm', 'complete', 'bench', 'describeImage', 'unloadVision', 'unloadModel'],
  calendar: ['calendarList', 'calendarEvents', 'calendarSave', 'listEvents', 'addEvent', 'deleteEvent'],
  contacts: ['contactIndex', 'contactDetails', 'contactNames'],
  sms: ['readRecentSms', 'sendSms'],
  voice: ['voiceSpeak', 'voiceMeasure', 'listenOnce', 'voiceSelfTest', 'ttsReport'],
  files: ['shareFile', 'viewFile', 'writeTextFile', 'readTextFile', 'fileSha256', 'saveImageToGallery'],
};
for (const [name, names] of Object.entries(groups)) {
  const queues = new Set(names.map(queue));
  check(queues.size === 1 && !queues.has(''), `${name}: las funciones unidas siguen en un solo hilo (${[...queues].join()})`);
}
// `cancel` tiene que poder actuar mientras `generate` sigue trabajando en el modelo.
check(
  queue('cancel') !== '' && queue('cancel') !== queue('generate'),
  'cancelar el modelo corre aparte de generar, para que siga pudiendo interrumpirlo',
);
// Los diálogos de permisos y el selector de archivos siguen en el hilo principal de Android.
for (const name of [
  'requestSmsPermission',
  'requestCalendarPermission',
  'requestLocationPermission',
  'requestContactsPermission',
  'requestMicrophonePermission',
  'pickFileChooser',
  'terminalFloat',
  'terminalUnfloat',
]) {
  check(queue(name) === 'Queues.MAIN', `${name} sigue en el hilo principal`);
}

// 4. El helper crea hilos con nombre y daemon, y un pool acotado para el trabajo independiente.
const helper = read(`${dir}/PyroHornsThreads.kt`);
check(/isDaemon = true/.test(helper), 'los hilos propios son daemon: no impiden cerrar el proceso');
check(/newSingleThreadExecutor/.test(helper), 'las colas con estado son de un solo hilo: conservan el orden');
check(/ThreadPoolExecutor\([\s\S]*?TimeUnit\.SECONDS/.test(helper), 'el pool de trabajo tiene tope de hilos y los reutiliza');
// Con una cola sin límite, Java no pasa de la base: base = tope, o el pool de 8 se quedaba en 2 hilos.
check(/ThreadPoolExecutor\(\s*max,\s*max,/.test(helper) && /allowCoreThreadTimeOut\(true\)/.test(helper), 'el pool usa de verdad todos sus hilos y cierra los ociosos');
const linux = read(`${dir}/PyroHornsLinux.kt`);
check(/@Synchronized\s+private fun prootLibs/.test(linux) && /Os\.readlink/.test(linux) && /@Synchronized\s+private fun refreshDns/.test(linux), 'órdenes de Linux a la vez: los enlaces de proot y las DNS no se rehacen a medias');
for (const name of ['intake', 'sms', 'calendar', 'alarm', 'contacts', 'files', 'voice', 'audio', 'ocr', 'model', 'modelControl', 'work', 'linuxRun']) {
  check(new RegExp(`val ${name} = (serial|pool)\\("PyroHorns\\.${name}"`).test(helper), `PyroHornsThreads define el hilo ${name}`);
}
check(/val sensors = serial\("PyroHorns\.sensors"/.test(helper), 'PyroHornsThreads define la cola de sensores');
check(
  ['startLux', 'stopLux', 'startSound', 'stopSound'].every((name) => queue(name) === 'PyroHornsThreads.sensors'),
  'los sensores inician y paran en su cola serial propia',
);

done();
