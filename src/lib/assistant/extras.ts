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
