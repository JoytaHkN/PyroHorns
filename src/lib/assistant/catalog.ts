/**
 * Catálogo de intenciones (P24–P25). Criterio unificado:
 *  - Si existe una intención equivalente en OHF-Voice/intents (Home Assistant), usa su nombre (HassStartTimer…) y
 *    sus frases. Esas plantillas se adaptaron al español y tienen licencia CC-BY-4.0 (ver THIRD_PARTY_NOTICES).
 *  - Si no existe, el nombre empieza por «Pyro» (PyroCall, PyroEmail…) y las frases siguen la misma sintaxis.
 * Cada plantilla devuelve sus ranuras; el constructor decide la acción, o pide un dato que falta.
 */
import type { Action } from './actions';
import { foldText } from './template';
import { appFromWords, splitApp, type AppId, type SettingKind } from './extras';
import { dateFromText, dayLabel, durationSeconds, dayOf, hhmm, labelOf, stripHonorifics, timeOf } from './slots';

export type Route =
  | { kind: 'action'; action: Action }
  | { kind: 'question'; text: string }
  | { kind: 'answer'; text: string };

type Slots = Record<string, string>;

export interface Intent {
  name: string;
  source: 'home-assistant' | 'pyrohorns';
  templates: string[];
  build: (s: Slots, now: Date) => Route | null;
}

const act = (action: Action): Route => ({ kind: 'action', action });
const ask = (text: string): Route => ({ kind: 'question', text });
const answer = (text: string): Route => ({ kind: 'answer', text });
const NO_TIMERS = 'No llevo el control de los temporizadores. Míralos o cancélalos en la app Reloj.';

/** Quita la puntuación y las palabras de enlace que sobran al sacar la hora y el día: «Dentista, .» → «Dentista» (P32-4). */
function tidy(text: string): string {
  const edges = (s: string) => s.replace(/^[\s,.;:¡!¿?-]+|[\s,.;:¡!¿?-]+$/g, '');
  const clean = edges(text.replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' '));
  return edges(clean.replace(/^(?:(?:la|el|una|un|a|de|del)\s+)+/i, '').replace(/(?:\s+(?:el|la|al|a|de|del|para|en))+$/i, ''));
}

/** Calendario: «reunión con Ana el viernes a las 10» → evento con invitado. */
function calendarRoute(resto: string, now: Date): Route {
  const t = timeOf(resto);
  if (!t) return ask('¿A qué hora?');
  const d = dayOf(t.rest, now);
  // «en el calendario» dice dónde guardarlo, no cómo se llama.
  let rest = d.rest.replace(/\b(?:en|a)\s+(?:el|mi)\s+(?:calendario|agenda)\b/gi, ' ');
  let guest: string | undefined;
  const g = rest.match(/\bcon\s+(.+)$/i);
  if (g) {
    guest = stripHonorifics(tidy(g[1]!));
    rest = rest.slice(0, g.index).trim();
  }
  const title = tidy(rest);
  if (!title) return ask('¿Qué quieres agendar?');
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d.offset, t.h, t.m).getTime();
  return act({ type: 'event', title, start, minutes: 60, ...(guest ? { guest } : {}) });
}

/** «mamá, la tengo guardada como Ma»: el que vale es el nombre con el que está guardado. */
const SAVED_AS = /^.*?[,\s]+(?:que\s+)?(?:(?:la|lo)\s+tengo|est[aá])\s+(?:(?:guardad|agendad|anotad|registrad)[oa]\s+)?como\s+(.+)$/i;

/** Llamada: el nombre sin tratamientos y el canal (teléfono o WhatsApp). */
function callRoute(s: Slots): Route {
  const said = (s.nombre ?? '').replace(/[.!?…\s]+$/, '');
  const name = stripHonorifics(SAVED_AS.exec(said)?.[1] ?? s.nombre ?? '');
  if (!name || /^por\b/i.test(name)) return ask('¿A quién quieres llamar?');
  const canal = foldText(s.canal ?? '');
  return act({ type: 'call', name, channel: /whats|wasap|^wa$/.test(canal) ? 'whatsapp' : 'phone' });
}

export const CATALOG: Intent[] = [
  // Temporizadores (Home Assistant: HassCancelTimer, HassTimerStatus)
  {
    name: 'HassCancelTimer',
    source: 'home-assistant',
    templates: ['<cancelar> [(el|un|mi|mis|los|todos los) ]temporizador[es]', '<cancelar> todos los temporizadores'],
    build: () => answer(NO_TIMERS),
  },
  {
    name: 'HassTimerStatus',
    source: 'home-assistant',
    templates: ['estado[s] [(de|del) ][(mis|mi|el) ]temporizador[es]', '(cuanto|cuanta) [tiempo ](queda|falta) [(en|para|del) ][(mi|el) ]temporizador'],
    build: () => answer(NO_TIMERS),
  },
  // Hora y fecha (Home Assistant: HassGetCurrentTime, HassGetCurrentDate)
  {
    name: 'HassGetCurrentTime',
    source: 'home-assistant',
    templates: ['[<dime> ][que ]hora es[ ahora]', '[<dime> ]la hora[ actual]', 'hora actual'],
    build: (_s, now) => answer(`Son las ${hhmm(now)}.`),
  },
  {
    name: 'HassGetCurrentDate',
    source: 'home-assistant',
    templates: ['[<dime> ][que ]dia es[ hoy]', '[<dime> ][que ]fecha es[ hoy]', '[<dime> ]la fecha[ de hoy]', 'fecha de hoy'],
    build: (_s, now) => answer(`Hoy es ${dayLabel(now)}.`),
  },
  // Listas y tareas (Home Assistant: HassListAddItem, HassListCompleteItem)
  {
    name: 'HassListCompleteItem',
    source: 'home-assistant',
    templates: ['<marcar> {item} (en|de) [(mi|la|el) ]lista[ de {name}]'],
    build: (s) => {
      const item = (s.item ?? '').trim();
      return item ? act({ type: 'complete', text: item }) : null;
    },
  },
  {
    name: 'PyroCompleteTask',
    source: 'pyrohorns',
    templates: ['<marcar> [(como) ]<hecho> [(la|el) ]tarea [(de|del) ]{texto}', '<marcar> [(la|el) ]tarea [(de|del) ]{texto} [(como) ]<hecho>'],
    build: (s) => {
      const text = (s.texto ?? '').trim();
      return text ? act({ type: 'complete', text }) : null;
    },
  },
  {
    name: 'PyroListTasks',
    source: 'pyrohorns',
    templates: ['[(<dime>|que) ][(mis|las) ]tareas[ (pendientes|tengo|hay|me quedan)]', '[(<dime>|que) ][(mis|las) ]pendientes[ (tengo|hay)]'],
    build: () => act({ type: 'list', what: 'tasks' }),
  },
  {
    name: 'PyroListNotes',
    source: 'pyrohorns',
    templates: ['[(<dime>|que) ][(mis|las) ]notas[ (tengo|hay)]'],
    build: () => act({ type: 'list', what: 'notes' }),
  },
  {
    name: 'HassListAddItem',
    source: 'home-assistant',
    templates: ['<anadir> {item} (a|en) [(mi|el|la) ]lista[ (de|del) {name}]', '<anadir> {item} (a|en) [(mi|el|la) ]lista'],
    build: (s) => {
      const item = (s.item ?? '').trim();
      if (!item) return null;
      const list = (s.name ?? '').trim();
      return act({ type: 'task', text: list ? `${item} (lista ${list})` : item });
    },
  },
  {
    name: 'PyroTask',
    source: 'pyrohorns',
    templates: ['<anotar> [(la|una|un) ]tarea [(de|para) ]{texto}', '<crear> [(una|un) ]tarea [(de|para) ]{texto}'],
    build: (s) => {
      const text = (s.texto ?? '').trim();
      return text ? act({ type: 'task', text }) : null;
    },
  },
  {
    name: 'PyroNote',
    source: 'pyrohorns',
    templates: ['<anotar> [(que|de|sobre) ]{texto}', 'nota [(que|de|sobre) ]{texto}'],
    build: (s) => {
      const text = (s.texto ?? '').trim();
      return text ? act({ type: 'note', text }) : null;
    },
  },
  // Contactos, llamadas y correo (sin equivalente en Home Assistant)
  {
    name: 'PyroCall',
    source: 'pyrohorns',
    templates: [
      '<llamar> {nombre} por [(el|mi) ]{canal}',
      '<llamar> [por [(el|mi) ]{canal} ][(a|al|a la|a los|a las) ]{nombre}',
      '<llamar>',
    ],
    build: (s) => callRoute(s),
  },
  {
    name: 'PyroEmail',
    source: 'pyrohorns',
    templates: ['[(busca|buscar|dame|dime|cual es|como es) ][(el|mi|la) ](correo|email|mail|e-mail)[ electronico] [(de|del|para) ]{nombre}'],
    build: (s) => {
      const name = stripHonorifics(s.nombre ?? '');
      return name ? act({ type: 'email', name }) : ask('¿De quién quieres el correo?');
    },
  },
  // Calendario: abrir un día (solo lectura; no crea nada, así que no necesita confirmación en el modelo)
  {
    name: 'PyroOpenCalendar',
    source: 'pyrohorns',
    templates: [
      '[(abre|abrir|abreme|muestrame|mostrar|ver|ahora) ][(el|mi) ]calendario[ (en|del|de|para|el) ][(la fecha|el dia|la) ]{fecha}',
      '[(abre|abrir|abreme|muestrame|mostrar|ver|ahora) ][(el|mi) ]calendario',
    ],
    build: (s, now) => {
      const fecha = (s.fecha ?? '').trim();
      const day = fecha ? dateFromText(fecha, now) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return day ? act({ type: 'openCalendar', start: day.getTime() }) : ask('¿Qué fecha quieres ver?');
    },
  },
  // Calendario y alarmas
  {
    name: 'PyroCalendar',
    source: 'pyrohorns',
    templates: ['<agendar> {resto}', '<poner> en [la ]agenda {resto}'],
    build: (s, now) => calendarRoute(s.resto ?? '', now),
  },
  {
    name: 'PyroAlarm',
    source: 'pyrohorns',
    templates: ['<poner> [(una|la|me) ]alarma {resto}', '(despiertame|despierta) {resto}'],
    build: (s) => {
      const resto = s.resto ?? '';
      const t = timeOf(resto);
      if (!t) return ask('¿A qué hora pongo la alarma?');
      return act({ type: 'alarm', hour: t.h, minute: t.m, label: labelOf(resto) });
    },
  },
  // Temporizadores (Home Assistant: HassStartTimer)
  {
    name: 'HassStartTimer',
    source: 'home-assistant',
    templates: ['<poner> [(un|el) ]temporizador {resto}', 'temporizador [(de|por|durante) ]{resto}', 'avisame en {resto}'],
    build: (s) => {
      const resto = s.resto ?? '';
      const seconds = durationSeconds(resto);
      if (seconds === null) return ask('¿De cuánto tiempo?');
      return act({ type: 'timer', seconds, label: labelOf(resto) });
    },
  },
  // Habilidades tipo Celia (2026-12-20): vídeo antes que música para que «pon un vídeo de…» no caiga en la música.
  {
    name: 'PyroPlayVideo',
    source: 'pyrohorns',
    templates: ['<reproducir> [(un|el|los|unos|mi) ](video|videos|pelicula|serie|trailer)[ (de|del|sobre|llamado|llamada)] {texto}', '<reproducir> [(un|el|mi) ](video|videos|pelicula|serie)'],
    build: (s) => {
      const { query, pkg } = splitApp(s.texto ?? '', 'video');
      return act({ type: 'media', kind: 'video', query, ...(pkg ? { pkg } : {}) });
    },
  },
  {
    name: 'PyroPlayMusic',
    source: 'pyrohorns',
    templates: [
      '<reproducir> [(una|la|el|mi|unas|algo de) ](cancion|canciones|musica|tema|playlist|lista de reproduccion|album|disco)[ (de|del|llamada|llamado)] {texto}',
      '<reproducir> [(una|la|el|mi|unas|algo de) ](cancion|canciones|musica|tema|playlist|lista de reproduccion|album|disco)',
      '(reproduce|reproducir|toca|tocar|escuchar|quiero escuchar|quiero oir) {texto}',
    ],
    build: (s) => {
      const { query, pkg } = splitApp(s.texto ?? '', 'music');
      return act({ type: 'media', kind: 'music', query, ...(pkg ? { pkg } : {}) });
    },
  },
  {
    name: 'PyroAppSearch',
    source: 'pyrohorns',
    templates: ['<buscar> {texto} en [(google|la app de) ]{app}', '<buscar> {texto} (cerca|cerca de mi|cerca de aqui|cerca de casa)'],
    build: (s) => {
      const q = (s.texto ?? '').trim();
      const nearby = !s.app;
      const app: AppId | null = nearby ? 'maps' : appFromWords(s.app!);
      if (!app || !q) return null;
      return act({ type: 'appTask', app, verb: 'search', text: nearby ? `${q} cerca de mí` : q });
    },
  },
  {
    name: 'PyroEmailCompose',
    source: 'pyrohorns',
    templates: ['(redacta|redactar|escribe|escribir|manda|mandar|envia|enviar|prepara|preparar) (un|otro|el) (correo|email|mail)[ (sobre|acerca de|que diga|con|diciendo) {texto}]'],
    build: (s) => act({ type: 'appTask', app: 'gmail', verb: 'compose', text: (s.texto ?? '').trim() }),
  },
  {
    name: 'PyroMessageCompose',
    source: 'pyrohorns',
    templates: ['(redacta|redactar|escribe|escribir|manda|mandar|envia|enviar) (un|el) mensaje (por|en|de|con) {app}[ (que diga|diciendo|sobre) {texto}]'],
    build: (s) => {
      const app = appFromWords(s.app ?? '');
      return app === 'whatsapp' || app === 'telegram' ? act({ type: 'appTask', app, verb: 'compose', text: (s.texto ?? '').trim() }) : null;
    },
  },
  {
    name: 'PyroStopwatch',
    source: 'pyrohorns',
    templates: ['(abre|abrir|inicia|iniciar|pon|poner|activa|activar) (el|un) cronometro'],
    build: () => act({ type: 'appTask', app: 'clock', verb: 'stopwatch' }),
  },
  {
    name: 'PyroNewContact',
    source: 'pyrohorns',
    templates: ['<crear> [un ]contacto[ nuevo][ (llamado|de|con nombre) {texto}]', '(guarda|guardar) (un )?contacto[ (llamado|de|con nombre) {texto}]'],
    build: (s) => act({ type: 'appTask', app: 'contacts', verb: 'newContact', text: (s.texto ?? '').trim() }),
  },
  {
    name: 'PyroNavigateHome',
    source: 'pyrohorns',
    templates: ['(llevame|lleva me|llevarme|navega|navegar|ir|vamos|como llego|ruta) a casa', '(llevame|llevarme) a mi casa', 'navega a mi casa'],
    build: () => act({ type: 'navigate', destination: 'casa', home: true }),
  },
  {
    name: 'PyroNavigate',
    source: 'pyrohorns',
    templates: [
      '(llevame|llevarme|navega|navegar|dirigeme|como llego|ruta|indicame como llegar|como ir) (a|al|a la|hasta|hacia) {lugar}',
      '(abre|abrir|muestrame|mostrar) (el )?mapa[ (de|a|hacia)] {lugar}',
      'navegacion (a|al|a la|hacia) {lugar}',
    ],
    build: (s) => {
      const destination = (s.lugar ?? '').trim().replace(/^(?:la|el|los|las)\s+(?=\S+\s)/i, '');
      if (!destination) return ask('¿A dónde quieres ir?');
      return act({ type: 'navigate', destination, ...(/^(?:mi\s+)?casa$/i.test(destination) ? { home: true } : {}) });
    },
  },
  {
    name: 'PyroWeather',
    source: 'pyrohorns',
    templates: ['[(como|que) ]esta el (tiempo|clima)[ (hoy|ahora|en|de|para) ][{lugar}]', '(que|como) (tiempo|clima) (hace|va a hacer)[ (hoy|ahora|manana|en) ][{lugar}]', '(clima|el tiempo)[ (en|de|para) ]{lugar}', 'va a llover[ (hoy|manana|en) ][{lugar}]'],
    build: (s) => act({ type: 'search', kind: 'weather', query: (s.lugar ?? '').trim().replace(/^(?:hoy|ahora|manana|mañana)$/i, '') }),
  },
  {
    name: 'PyroSports',
    source: 'pyrohorns',
    templates: ['(resultados|marcador|como (quedo|va|quedaron)|cuanto (quedo|va|quedaron)) [(del|de la|de los|de las|de) ]{texto}', 'resultados (deportivos|de futbol|de deportes)'],
    build: (s) => act({ type: 'search', kind: 'sports', query: (s.texto ?? '').trim() }),
  },
  {
    name: 'PyroShop',
    source: 'pyrohorns',
    templates: ['(busca|buscar|compra|comprar|quiero comprar) [(un|una|unos|unas|el|la|los|las) ]{texto} (para comprar|en tiendas|en oferta|barato)', '(busca|buscar) productos [(de|nuevos de|sobre) ]{texto}'],
    build: (s) => {
      const q = (s.texto ?? '').trim();
      return q ? act({ type: 'search', kind: 'shop', query: q }) : ask('¿Qué producto buscas?');
    },
  },
  {
    name: 'PyroSearch',
    source: 'pyrohorns',
    templates: ['<buscar> [en (internet|google|la web)] {texto}', '<buscar> {texto} en (internet|google|la web)'],
    build: (s) => {
      const q = (s.texto ?? '').trim();
      // «busca a Pedro» o «busca mis notas» no son de internet: eso lo atienden contactos y notas, o el modelo.
      if (!q || /^(?:a\s|mis\s|mi\s|en mis\s|la nota|las notas|el correo)/i.test(q)) return null;
      return act({ type: 'search', kind: 'web', query: q });
    },
  },
  {
    name: 'PyroTorchOn',
    source: 'pyrohorns',
    templates: ['<encender> la linterna', '<encender> [(el|la) ](flash|luz)[ del telefono]', 'linterna'],
    build: () => act({ type: 'torch', on: true }),
  },
  {
    name: 'PyroTorchOff',
    source: 'pyrohorns',
    templates: ['<apagar> la linterna', '<apagar> [(el|la) ](flash|luz)[ del telefono]'],
    build: () => act({ type: 'torch', on: false }),
  },
  {
    name: 'PyroScreenshot',
    source: 'pyrohorns',
    templates: ['(haz|hacer|toma|tomar|saca|sacar) [(una|la) ]captura[ de pantalla]', 'captura de pantalla', 'screenshot'],
    build: () => act({ type: 'screenshot' }),
  },
  {
    name: 'PyroSetting',
    source: 'pyrohorns',
    templates: ['<encender> [(el|la|los|las|mi) ]{cosa}', '<apagar> [(el|la|los|las|mi) ]{cosa}', '(abre|abrir|ajustes de) [(el|la|los|las|mi) ]{cosa}'],
    build: (s) => {
      const c = foldText(s.cosa ?? '');
      const which: SettingKind | null = /bluetooth/.test(c)
        ? 'bluetooth'
        : /ubicacion|gps/.test(c)
          ? 'location'
          : /modo avion|avion/.test(c)
            ? 'airplane'
            : /zona wifi|hotspot|compartir internet|punto de acceso/.test(c)
              ? 'hotspot'
              : /\bnfc\b/.test(c)
                ? 'nfc'
                : /^(?:sonido|sonidos)$/.test(c)
                  ? 'sound'
                  : /^pantalla$/.test(c)
                    ? 'display'
                    : /^bateria$/.test(c)
                      ? 'battery'
                      : null;
      return which ? act({ type: 'setting', which }) : null;
    },
  },
  {
    name: 'PyroCamera',
    source: 'pyrohorns',
    templates: [
      '(quiero|vamos a|voy a) (hacer|tomar|sacar|grabar) (una|un) {modo}',
      '(haz|hacer|toma|tomar|saca|sacar|graba|grabar) (una|un) {modo}',
      '(abre|abrir) la camara {modo}',
    ],
    build: (s) => {
      const m = foldText(s.modo ?? '');
      if (/selfie|frontal|delantera/.test(m)) return act({ type: 'camera', mode: 'selfie' });
      if (/^video/.test(m)) return act({ type: 'camera', mode: 'video' });
      if (/^foto/.test(m)) return act({ type: 'camera', mode: 'photo' });
      return null;
    },
  },
];
