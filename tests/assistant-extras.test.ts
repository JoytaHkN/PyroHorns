import { parseRoute } from '@/lib/assistant/intents';
import { cameraIntents, launchFirst, mediaIntents, navigationIntents, searchIntents, splitApp } from '@/lib/assistant/extras';
import { describeAction, type Action } from '@/lib/assistant/actions';
import { check, done } from './helpers';

const now = new Date(2026, 11, 20, 12, 0);
const act = (s: string): Action | null => {
  const r = parseRoute(s, now);
  return r && r.kind === 'action' ? r.action : null;
};
const is = (s: string, type: string, extra: Record<string, unknown> = {}) => {
  const a = act(s) as Record<string, unknown> | null;
  check(!!a && a.type === type && Object.entries(extra).every(([k, v]) => a[k] === v), `«${s}» → ${type} ${JSON.stringify(extra)} (salió ${JSON.stringify(a)})`);
};

// Música y vídeo
is('pon música de Shakira', 'media', { kind: 'music', query: 'Shakira' });
is('reproduce la canción Bohemian Rhapsody', 'media', { kind: 'music', query: 'Bohemian Rhapsody' });
is('reproduce una canción', 'media', { kind: 'music', query: '' });
is('pon música de Shakira en Spotify', 'media', { kind: 'music', query: 'Shakira', pkg: 'com.spotify.music' });
is('pon un video de gatos', 'media', { kind: 'video', query: 'gatos' });
is('reproduce el video de cocina en YouTube', 'media', { kind: 'video', query: 'cocina', pkg: 'com.google.android.youtube' });
// Navegación
is('llévame a casa', 'navigate', { home: true });
is('llévame al aeropuerto', 'navigate', { destination: 'aeropuerto' });
is('cómo llego a la plaza mayor', 'navigate', { destination: 'plaza mayor' });
// Búsquedas
is('cómo está el tiempo hoy', 'search', { kind: 'weather' });
is('busca en internet recetas de arroz', 'search', { kind: 'web', query: 'recetas de arroz' });
is('busca productos nuevos de auriculares', 'search', { kind: 'shop', query: 'auriculares' });
check(act('busca a Pedro') === null || (act('busca a Pedro') as Action).type !== 'search', 'busca a Pedro no es una búsqueda web');
// Ajustes y herramientas
is('enciende la linterna', 'torch', { on: true });
is('apaga la linterna', 'torch', { on: false });
is('haz una captura de pantalla', 'screenshot');
is('activa el bluetooth', 'setting', { which: 'bluetooth' });
is('abre los ajustes de ubicación', 'setting', { which: 'location' });
is('quiero hacer una foto', 'camera', { mode: 'photo' });
is('haz un selfie', 'camera', { mode: 'selfie' });
// Apps de Google y mensajería (fase 3)
is('busca pizzerías en Maps', 'appTask', { app: 'maps', verb: 'search', text: 'pizzerías' });
is('busca farmacias cerca de mí', 'appTask', { app: 'maps', verb: 'search' });
is('redacta un correo sobre la reunión', 'appTask', { app: 'gmail', verb: 'compose', text: 'la reunión' });
is('escribe un mensaje por WhatsApp que diga llego tarde', 'appTask', { app: 'whatsapp', verb: 'compose', text: 'llego tarde' });
is('manda un mensaje por Telegram diciendo hola', 'appTask', { app: 'telegram', verb: 'compose', text: 'hola' });
is('abre el cronómetro', 'appTask', { app: 'clock', verb: 'stopwatch' });
is('crea un contacto llamado Pedro', 'appTask', { app: 'contacts', verb: 'newContact', text: 'Pedro' });
is('busca recetas de arroz en internet', 'search', { kind: 'web' });
// No se pisa lo que ya había
is('pon una alarma a las 7', 'alarm');
is('pon un temporizador de 5 minutos', 'timer');
is('añade leche a mi lista', 'task');
check(act('abre WhatsApp') === null, 'abre WhatsApp sigue yendo a abrir app (no es un ajuste)');
check(act('explícame la fotosíntesis') === null, 'lo general sigue yendo al modelo');

// Intenciones de Android
check(splitApp('Shakira en Spotify', 'music').pkg === 'com.spotify.music', 'splitApp: Spotify');
check(splitApp('Spotify', 'music').query === '', 'splitApp: solo la app');
check(mediaIntents('music', 'Shakira')[0]!.action === 'android.media.action.MEDIA_PLAY_FROM_SEARCH', 'música: primero MEDIA_PLAY_FROM_SEARCH');
check(mediaIntents('music', 'Shakira').length === 2, 'música: con respaldo web');
check(navigationIntents('Plaza Mayor')[0]!.data === 'google.navigation:q=Plaza%20Mayor', 'navegación: Google Maps primero');
check(navigationIntents('x').some((i) => i.data?.startsWith('geo:')), 'navegación: respaldo geo: para otras apps de mapas');
check(searchIntents('weather', 'Lima')[0]!.extras?.query === 'clima en Lima', 'clima: consulta');
check(cameraIntents('selfie')[0]!.extras?.['android.intent.extra.USE_FRONT_CAMERA'] === 'true', 'selfie: cámara frontal');
check(describeAction({ type: 'navigate', destination: 'casa', home: true }) === 'Navegar a casa', 'describir: navegar a casa no enseña la dirección');

(async () => {
  const tried: string[] = [];
  const ok = await launchFirst(mediaIntents('music', 'x'), async (s) => {
    tried.push(s.action);
    return tried.length === 2;
  });
  check(ok && tried.length === 2, 'launchFirst prueba hasta que una app responde');
  check(!(await launchFirst(mediaIntents('music', 'x'), async () => false)), 'launchFirst devuelve false si ninguna responde');
  done();
})();
