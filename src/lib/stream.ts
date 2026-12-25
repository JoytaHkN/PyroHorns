/**
 * Transmitir como PlayBridge (MPL-2.0; solo ideas, código propio): enlaces de video, listas M3U/IPTV, calidades de un HLS, cola y
 * progreso. Puro. La tele baja el enlace sola: no pasa por el teléfono (por eso no sirven los que piden cabeceras o inicio de sesión).
 */

export interface QueueItem {
  id: string;
  name: string;
  /** `content://` o `file://` (archivo del teléfono) o `https://` (enlace). */
  uri: string;
  mime: string;
  /** Segundos que se muestra una foto (solo fotos). */
  hold?: number;
  group?: string;
}

const MIME: Record<string, string> = {
  m3u8: 'application/x-mpegURL',
  mpd: 'application/dash+xml',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  ts: 'video/mp2t',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  wav: 'audio/wav',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

/** La extensión de la dirección, sin la consulta ni el fragmento. */
export function extensionOf(url: string): string {
  const last = (url.split(/[?#]/)[0] ?? '').replace(/^[a-z]+:\/\/[^/]*/i, '').split('/').pop() ?? '';
  return last.includes('.') ? last.slice(last.lastIndexOf('.') + 1).toLowerCase() : '';
}

/** El tipo de un enlace por su terminación; null si no parece un medio (una página web, por ejemplo). */
export function mimeOfUrl(url: string): string | null {
  return MIME[extensionOf(url)] ?? null;
}

/** Solo https: un enlace sin cifrar puede ser cambiado en el camino, y la tele lo pide por su cuenta. */
export const isStreamUrl = (text: string): boolean => /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(text.trim()) && /^https:/i.test(text.trim());

export interface PlaylistEntry {
  title: string;
  url: string;
  group: string;
  logo: string;
}

/** Una lista M3U de IPTV: «#EXTINF:-1 tvg-logo="…" group-title="…",Nombre» y, en la línea siguiente, el enlace. */
export function parseM3u(text: string): PlaylistEntry[] {
  const out: PlaylistEntry[] = [];
  let info: { title: string; group: string; logo: string } | null = null;
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const attr = (name: string) => new RegExp(`${name}="([^"]*)"`, 'i').exec(line)?.[1] ?? '';
      info = { title: line.includes(',') ? line.slice(line.lastIndexOf(',') + 1).trim() : '', group: attr('group-title'), logo: attr('tvg-logo') };
    } else if (!line.startsWith('#') && /^https?:\/\//i.test(line)) {
      out.push({ title: info?.title || line.split('/').pop() || line, url: line, group: info?.group ?? '', logo: info?.logo ?? '' });
      info = null;
    }
  }
  return out;
}

/** ¿El texto es la lista maestra de un HLS (con calidades) y no una lista de reproducción de canales? */
export const isHlsMaster = (text: string): boolean => text.includes('#EXT-X-STREAM-INF');

export interface Variant {
  label: string;
  url: string;
  bandwidth: number;
}

const resolve = (base: string, ref: string): string => {
  try {
    return new URL(ref, base).toString();
  } catch {
    return ref;
  }
};

/** Las calidades de un HLS maestro, de mejor a peor, con la dirección ya completa. */
export function hlsVariants(text: string, base: string): Variant[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const out: Variant[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]!.startsWith('#EXT-X-STREAM-INF')) continue;
    const next = lines.slice(i + 1).find((l) => l && !l.startsWith('#'));
    if (!next) continue;
    const bandwidth = Number(/BANDWIDTH=(\d+)/i.exec(lines[i]!)?.[1] ?? 0);
    const height = /RESOLUTION=\d+x(\d+)/i.exec(lines[i]!)?.[1];
    out.push({ label: height ? `${height}p` : bandwidth ? `${Math.round(bandwidth / 1000)} kbps` : 'Calidad', url: resolve(base, next), bandwidth });
  }
  return out.sort((a, b) => b.bandwidth - a.bandwidth);
}

/** Cómo se llama un enlace en la lista: el nombre del archivo sin extensión, o el sitio. */
export function nameOfUrl(url: string): string {
  try {
    const u = new URL(url);
    const file = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '').replace(/\.[a-z0-9]{2,5}$/i, '');
    return (file || u.hostname).replace(/[-_]+/g, ' ').slice(0, 80);
  } catch {
    return url.slice(0, 60);
  }
}

// ---- Cola: qué suena después ----

export type Repeat = 'no' | 'lista' | 'una';

/** El número del que sigue al terminar el actual; null si ya no hay más. */
export function nextIndex(length: number, at: number, repeat: Repeat, shuffle = false, random = Math.random): number | null {
  if (!length) return null;
  if (repeat === 'una') return at;
  if (shuffle && length > 1) {
    let n = at;
    while (n === at) n = Math.floor(random() * length);
    return n;
  }
  if (at + 1 < length) return at + 1;
  return repeat === 'lista' ? 0 : null;
}

export const previousIndex = (length: number, at: number): number | null => (length && at > 0 ? at - 1 : length ? 0 : null);

// ---- Progreso: seguir donde quedaste ----

export interface Progress {
  position: number;
  duration: number;
}

/** Desde dónde seguir: solo si pasaste los 15 s y no estás casi al final (95 %). 0 = desde el principio. */
export function resumeFrom(p: Progress | undefined): number {
  if (!p || p.duration <= 0 || p.position < 15) return 0;
  return p.position / p.duration >= 0.95 ? 0 : Math.floor(p.position);
}

/** Cuánto va, de 0 a 1. */
export const fraction = (p: Progress | undefined): number => (p && p.duration > 0 ? Math.min(1, p.position / p.duration) : 0);

// ---- Detectar medios en una página (navegador integrado) ----

/** Lo que se inyecta en la página: busca <video>, <audio>, <source> y direcciones .m3u8/.mpd/.mp4 que la página ya pidió. */
export const DETECT_SCRIPT = `
(function () {
  if (window.__pyroDetect) return;
  window.__pyroDetect = true;
  var seen = {};
  function send(url, kind) {
    if (!url || seen[url] || !/^https?:/i.test(url)) return;
    seen[url] = 1;
    window.ReactNativeWebView.postMessage(JSON.stringify({ url: url, kind: kind, title: document.title || '' }));
  }
  function scan() {
    if (document.hidden) return;
    document.querySelectorAll('video, audio, source').forEach(function (el) {
      send(el.currentSrc || el.src || el.getAttribute('src') || '', el.tagName.toLowerCase());
    });
    try {
      var all = performance.getEntriesByType('resource');
      // Solo lo que apareció desde la última pasada: no se vuelve a recorrer toda la lista cada vez.
      for (var i = lastResource; i < all.length; i++) {
        if (/\\.(m3u8|mpd|mp4|webm|mkv|mp3|m4a)(\\?|#|$)/i.test(all[i].name)) send(all[i].name, 'red');
      }
      lastResource = all.length;
    } catch (e) {}
  }
  var lastResource = 0;
  scan();
  setInterval(scan, 4000);
})();
true;
`;

export interface Detected {
  url: string;
  kind: string;
  title: string;
}

/** Lo que mandó la página, ya validado: solo enlaces https que parecen un medio; sin repetir. */
export function addDetected(list: Detected[], message: string): Detected[] {
  try {
    const m = JSON.parse(message) as Partial<Detected>;
    if (typeof m.url !== 'string' || !/^https:\/\//i.test(m.url) || m.url.length > 2000) return list;
    // Un blob o un fragmento de video (.ts, .m4s) no sirven solos: se piden por la lista, que sí se muestra.
    if (/\.(ts|m4s|aac)(\?|#|$)/i.test(m.url)) return list;
    if (!mimeOfUrl(m.url) && m.kind !== 'video' && m.kind !== 'audio' && m.kind !== 'source') return list;
    if (list.some((d) => d.url === m.url)) return list;
    return [...list, { url: m.url, kind: String(m.kind ?? ''), title: String(m.title ?? '').slice(0, 100) }].slice(-20);
  } catch {
    return list;
  }
}

// ---- Escanear una página sin abrirla (solo lee su HTML) ----

const MEDIA_URL = /https?:\/\/[^\s"'<>()\\]+?\.(?:m3u8|mpd|mp4|webm|mkv|mov|mp3|m4a|ogg|flac|wav)(?:\?[^\s"'<>\\]*)?/gi;

const unescapeHtml = (t: string) => t.replace(/\\u0026/gi, '&').replace(/\\\//g, '/').replace(/&amp;/gi, '&');

/**
 * Los medios que trae el HTML de una página: etiquetas <video>, <audio> y <source>, la etiqueta og:video y cualquier dirección
 * https a un video, audio o lista (.m3u8, .mpd…) escrita en la página o en sus datos. No ejecuta la página: lo que arma con
 * JavaScript, lo protegido o lo que va dentro de un reproductor incrustado no aparece (para eso está el navegador).
 */
export function scanHtml(html: string, base: string): Detected[] {
  const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const out = new Map<string, Detected>();
  const add = (ref: string | undefined, kind: string) => {
    if (!ref) return;
    let url: string;
    try {
      url = new URL(unescapeHtml(ref.trim()), base).toString();
    } catch {
      return;
    }
    if (!/^https:\/\//i.test(url) || url.length > 2000) return;
    // Un fragmento (.ts, .m4s) o una miniatura no sirven solos.
    if (/\.(ts|m4s|aac|jpg|jpeg|png|webp|gif|svg|css|js|vtt|srt)(\?|#|$)/i.test(url)) return;
    if (!mimeOfUrl(url) && kind !== 'video' && kind !== 'audio') return;
    if (!out.has(url)) out.set(url, { url, kind, title });
  };
  for (const m of html.matchAll(/<(video|audio|source)\b[^>]*?\b(?:src|data-src)\s*=\s*["']([^"']+)["']/gi)) add(m[2], m[1]!.toLowerCase() === 'audio' ? 'audio' : 'video');
  for (const m of html.matchAll(/<meta\b[^>]*?(?:property|name)\s*=\s*["']og:(?:video|audio)(?::url|:secure_url)?["'][^>]*?content\s*=\s*["']([^"']+)["']/gi)) add(m[1], 'video');
  // Los datos de la página escapan las barras (\/) y los &: se quitan antes de buscar direcciones.
  for (const m of unescapeHtml(html).matchAll(MEDIA_URL)) add(m[0], 'red');
  return [...out.values()].slice(0, 40);
}

/** Las páginas incrustadas (<iframe>) que vale la pena leer también: solo https, sin repetir. */
export function embeddedPages(html: string, base: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<iframe\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const url = new URL(unescapeHtml(m[1]!), base).toString();
      if (/^https:\/\//i.test(url) && url !== base) out.add(url.split('#')[0]!);
    } catch {
      // una dirección rota no corta la búsqueda
    }
  }
  return [...out].slice(0, 4);
}
