/**
 * Habilidades «tipo Celia» (pedido el 2026-12-20): música, vídeo, navegación, búsquedas, ajustes y cámara.
 * Funciones puras: convierten la orden en una lista de intenciones de Android que se prueban una tras otra hasta que
 * alguna app responda. No hay nada que confirmar: abrir una app es reversible (como `openApp`).
 */
import type { IntentSpec } from '@pyrohorns/llama';

export type SettingKind = 'bluetooth' | 'location' | 'airplane' | 'hotspot' | 'nfc' | 'sound' | 'display' | 'battery';
export type SearchKind = 'web' | 'weather' | 'sports' | 'shop';

/** Apps que se pueden nombrar en la orden («en Spotify»). Con Google instalado, YouTube Music y Maps también responden. */
const MUSIC_APPS: [RegExp, string][] = [
  [/spotify/, 'com.spotify.music'],
  [/youtube music|yt music/, 'com.google.android.apps.youtube.music'],
  [/deezer/, 'deezer.android.app'],
  [/huawei music|musica de huawei/, 'com.huawei.music'],
  [/amazon music/, 'com.amazon.mp3'],
];
const VIDEO_APPS: [RegExp, string][] = [
  [/netflix/, 'com.netflix.mediaclient'],
  [/youtube/, 'com.google.android.youtube'],
  [/huawei video|video de huawei/, 'com.huawei.himovie'],
  [/prime video|amazon prime/, 'com.amazon.avod.thirdpartyclient'],
];

const foldApp = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Separa «…en Spotify» de lo que se quiere oír: devuelve el texto limpio y el paquete si lo nombró. */
export function splitApp(text: string, kind: 'music' | 'video'): { query: string; pkg?: string } {
  const list = kind === 'music' ? MUSIC_APPS : VIDEO_APPS;
  const m = text.match(/^(.*?)[\s,]+(?:en|con|por|desde)\s+(?:la app de\s+|la aplicacion de\s+|el\s+|la\s+)?([^,]+)$/i);
  if (m) {
    const name = foldApp(m[2]!.trim());
    const hit = list.find(([re]) => re.test(name));
    if (hit) return { query: m[1]!.trim(), pkg: hit[1] };
  }
  const whole = foldApp(text.trim());
  const only = list.find(([re]) => new RegExp(`^(?:${re.source})$`).test(whole));
  return only ? { query: '', pkg: only[1] } : { query: text.trim() };
}

const enc = encodeURIComponent;

export function mediaIntents(kind: 'music' | 'video', query: string, pkg?: string): IntentSpec[] {
  const q = query.trim();
  const out: IntentSpec[] = [];
  if (kind === 'music') {
    out.push({
      action: 'android.media.action.MEDIA_PLAY_FROM_SEARCH',
      ...(pkg ? { package: pkg } : {}),
      extras: { query: q, 'android.intent.extra.focus': q ? 'vnd.android.cursor.item/*' : 'vnd.android.cursor.item/audio' },
    });
    out.push({ action: 'android.intent.action.VIEW', data: `https://music.youtube.com/search?q=${enc(q)}` });
  } else {
    if (pkg && !q) return [{ action: 'android.intent.action.MAIN', package: pkg }];
    out.push({ action: 'android.intent.action.VIEW', data: `https://www.youtube.com/results?search_query=${enc(q)}`, ...(pkg ? { package: pkg } : {}) });
    out.push({ action: 'android.intent.action.VIEW', data: `https://www.youtube.com/results?search_query=${enc(q)}` });
  }
  return out;
}

export function navigationIntents(destination: string): IntentSpec[] {
  const q = destination.trim();
  return [
    { action: 'android.intent.action.VIEW', data: `google.navigation:q=${enc(q)}`, package: 'com.google.android.apps.maps' },
    { action: 'android.intent.action.VIEW', data: `geo:0,0?q=${enc(q)}` }, // cualquier app de mapas (Petal Maps, OsmAnd…)
    { action: 'android.intent.action.VIEW', data: `https://www.google.com/maps/dir/?api=1&destination=${enc(q)}` },
  ];
}

export function searchQuery(kind: SearchKind, text: string): string {
  const t = text.trim();
  if (kind === 'weather') return t ? `clima en ${t}` : 'clima hoy';
  if (kind === 'sports') return t ? `resultados ${t}` : 'resultados deportes hoy';
  return t;
}

export function searchIntents(kind: SearchKind, text: string): IntentSpec[] {
  const q = searchQuery(kind, text);
  if (kind === 'shop') return [{ action: 'android.intent.action.VIEW', data: `https://www.google.com/search?tbm=shop&q=${enc(q)}` }];
  return [
    { action: 'android.intent.action.WEB_SEARCH', extras: { query: q } },
    { action: 'android.intent.action.VIEW', data: `https://www.google.com/search?q=${enc(q)}` },
  ];
}

const SETTINGS: Record<SettingKind, { action: string; label: string }> = {
  bluetooth: { action: 'android.settings.BLUETOOTH_SETTINGS', label: 'Bluetooth' },
  location: { action: 'android.settings.LOCATION_SOURCE_SETTINGS', label: 'ubicación' },
  airplane: { action: 'android.settings.AIRPLANE_MODE_SETTINGS', label: 'modo avión' },
  hotspot: { action: 'android.settings.WIRELESS_SETTINGS', label: 'conexiones (zona wifi)' },
  nfc: { action: 'android.settings.NFC_SETTINGS', label: 'NFC' },
  sound: { action: 'android.settings.SOUND_SETTINGS', label: 'sonido' },
  display: { action: 'android.settings.DISPLAY_SETTINGS', label: 'pantalla' },
  battery: { action: 'android.intent.action.POWER_USAGE_SUMMARY', label: 'batería' },
};

export const settingLabel = (kind: SettingKind) => SETTINGS[kind].label;
export const settingIntents = (kind: SettingKind): IntentSpec[] => [{ action: SETTINGS[kind].action }];

export function cameraIntents(mode: 'photo' | 'video' | 'selfie'): IntentSpec[] {
  if (mode === 'video') return [{ action: 'android.media.action.VIDEO_CAMERA' }];
  return [
    {
      action: 'android.media.action.STILL_IMAGE_CAMERA',
      ...(mode === 'selfie' ? { extras: { 'android.intent.extra.USE_FRONT_CAMERA': 'true' } } : {}),
    },
  ];
}

/** Prueba cada intención hasta que una app la atienda. */
export async function launchFirst(specs: IntentSpec[], launch: (s: IntentSpec) => Promise<boolean>): Promise<boolean> {
  for (const s of specs) if (await launch(s)) return true;
  return false;
}

/** Apps de Google y de mensajería con acciones propias (fase 3, pedido el 2026-12-21). */
export type AppId = 'maps' | 'gmail' | 'drive' | 'photos' | 'clock' | 'contacts' | 'whatsapp' | 'telegram';
export type AppVerb = 'open' | 'search' | 'compose' | 'stopwatch' | 'newContact';

export const APPS: Record<AppId, { label: string; pkg: string; words: RegExp }> = {
  maps: { label: 'Maps', pkg: 'com.google.android.apps.maps', words: /^(?:google )?maps?$|^mapas?$/ },
  gmail: { label: 'Gmail', pkg: 'com.google.android.gm', words: /^(?:gmail|google mail)$/ },
  drive: { label: 'Drive', pkg: 'com.google.android.apps.docs', words: /^(?:google )?drive$/ },
  photos: { label: 'Fotos', pkg: 'com.google.android.apps.photos', words: /^(?:google )?fotos$/ },
  clock: { label: 'Reloj', pkg: 'com.google.android.deskclock', words: /^(?:reloj|relojes|google reloj)$/ },
  contacts: { label: 'Contactos', pkg: 'com.google.android.contacts', words: /^(?:google )?contactos$/ },
  whatsapp: { label: 'WhatsApp', pkg: 'com.whatsapp', words: /^(?:whats ?app|wasap)$/ },
  telegram: { label: 'Telegram', pkg: 'org.telegram.messenger', words: /^telegram$/ },
};

/** «Google Maps», «fotos», «gmail»… → la app, o null. */
export function appFromWords(text: string): AppId | null {
  const t = foldApp(text.trim());
  return (Object.keys(APPS) as AppId[]).find((id) => APPS[id].words.test(t)) ?? null;
}

/**
 * Acciones propias por app. Android solo expone búsqueda pública en Maps; en Gmail, Drive y Fotos «buscar» abre la app
 * (sin acción de búsqueda disponible para terceros) y la respuesta lo dice. Redactar usa `mailto:` o el enlace de la app.
 */
export function appIntents(app: AppId, verb: AppVerb, text = ''): IntentSpec[] {
  const { pkg } = APPS[app];
  const q = text.trim();
  const open: IntentSpec = { action: 'android.intent.action.MAIN', package: pkg };
  if (verb === 'search' && app === 'maps') return [{ action: 'android.intent.action.VIEW', data: `geo:0,0?q=${enc(q)}`, package: pkg }, { action: 'android.intent.action.VIEW', data: `geo:0,0?q=${enc(q)}` }];
  if (verb === 'compose' && app === 'gmail') return [{ action: 'android.intent.action.SENDTO', data: `mailto:?body=${enc(q)}`, package: pkg }, { action: 'android.intent.action.SENDTO', data: `mailto:?body=${enc(q)}` }];
  if (verb === 'compose' && app === 'whatsapp') return [{ action: 'android.intent.action.VIEW', data: `https://wa.me/?text=${enc(q)}`, package: pkg }];
  if (verb === 'compose' && app === 'telegram') return [{ action: 'android.intent.action.VIEW', data: `tg://msg?text=${enc(q)}`, package: pkg }, { action: 'android.intent.action.VIEW', data: `https://t.me/share/url?url=%20&text=${enc(q)}` }];
  if (verb === 'newContact') return [{ action: 'android.intent.action.INSERT', data: 'content://com.android.contacts/contacts', ...(q ? { extras: { name: q } } : {}) }];
  return [open];
}

/** Lo que se dice al terminar (honesto cuando solo se pudo abrir la app). */
export function appResult(app: AppId, verb: AppVerb, text: string): string {
  const { label } = APPS[app];
  if (verb === 'search' && app === 'maps') return `Busqué «${text}» en Maps.`;
  if (verb === 'search') return `Abrí ${label}: Android no deja a otra app buscar dentro de ${label}, escribe «${text}» en su buscador.`;
  if (verb === 'compose') return `Abrí ${label} con el mensaje escrito; revísalo y envíalo tú.`;
  if (verb === 'newContact') return 'Abrí el formulario de contacto nuevo.';
  if (verb === 'stopwatch') return 'Abrí el Reloj: Android no deja a otra app iniciar el cronómetro, tócalo tú.';
  return `Abrí ${label}.`;
}

/** Pasos que tocan botones con estas palabras no corren solos: enviar, pagar, borrar o publicar se confirman (elegido el 2026-12-21). */
export const DANGEROUS_TAP = /\b(enviar|envia|send|pagar|pago|comprar|compra|buy|pay|borrar|eliminar|elimina|delete|remove|publicar|publica|post|transferir|confirmar pedido|place order)\b/i;

/** «toca «Redactar»», «escribe «hola»», «atrás», «espera 3»: los pasos de una rutina que actúan dentro de otra app. */
export function parseUiStep(line: string): { step: 'tap' | 'type' | 'back' | 'wait'; text?: string; seconds?: number } | null {
  const t = line.trim();
  const quoted = (rest: string) => /^[«"“](.+)[»"”]$/.exec(rest.trim())?.[1]?.trim();
  let m = /^(?:toca|pulsa|presiona|haz clic en|aprieta)\s+(.+)$/i.exec(t);
  if (m) {
    const text = quoted(m[1]!) ?? m[1]!.trim();
    return text ? { step: 'tap', text } : null;
  }
  m = /^(?:escribe|teclea|pon el texto)\s+(.+)$/i.exec(t);
  if (m) {
    const text = quoted(m[1]!);
    return text ? { step: 'type', text } : null; // sin comillas, «escribe…» es otra orden (notas, correo…)
  }
  if (/^(?:atras|vuelve|volver|regresa)(?: atras)?$/i.test(foldApp(t))) return { step: 'back' };
  m = /^espera\s+(\d{1,2})(?:\s*(?:s|seg|segundos?))?$/i.exec(t);
  if (m) return { step: 'wait', seconds: Math.min(30, Number(m[1])) };
  return null;
}
