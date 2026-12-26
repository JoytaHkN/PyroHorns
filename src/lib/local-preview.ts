/**
 * Servidores locales (IOPaint, Image Extender, vistas previas del Taller, simulaciones…): cualquier cosa que levante una página en
 * 127.0.0.1 se puede ver dentro de la app. Puro: lectura de las líneas que imprimen los programas.
 */
import { previewLine, previewUrl } from './preview';

/** Una línea de un trabajo en Debian → dirección local que se acaba de levantar (`@@listo <url>` o la que imprime un servidor de desarrollo). */
export function localUrlFromLine(line: string): string | null {
  const text = line.replace(/\u001b\[[0-9;]*m/g, '').trim();
  if (text.startsWith('@@listo ')) return previewUrl(text.slice(8)) ? text.slice(8).trim() : null;
  const event = previewLine(text);
  return event?.kind === 'url' ? event.url : null;
}

/** Nombre corto para el botón flotante. */
export function shortTitle(title: string, max = 22): string {
  const t = title.replace(/\s*\(.*\)\s*$/, '').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * Las páginas locales descargan con un enlace `download` a `blob:` o `data:` (Image Extender, IOPaint sin carpeta de salida); el WebView
 * de Android no sabe guardarlos. Este código, inyectado antes de cargar la página, los manda a la app como `{ t: 'descarga', name, data }`.
 * Los `blob:` se guardan al crearlos: la página suele revocarlos justo después del clic.
 */
export const DOWNLOAD_HOOK = `(function () {
  if (window.__phDescargas) return;
  window.__phDescargas = true;
  var blobs = {};
  var create = URL.createObjectURL, revoke = URL.revokeObjectURL;
  URL.createObjectURL = function (o) { var u = create.call(URL, o); if (o instanceof Blob) blobs[u] = o; return u; };
  URL.revokeObjectURL = function (u) { setTimeout(function () { delete blobs[u]; revoke.call(URL, u); }, 60000); };
  function post(m) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  function send(name, href) {
    var got = blobs[href] ? Promise.resolve(blobs[href]) : fetch(href).then(function (r) { return r.blob(); });
    got.then(function (b) {
      return new Promise(function (ok, ko) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = ko; fr.readAsDataURL(b); });
    }).then(function (data) { post({ t: 'descarga', name: name, data: data }); }, function (e) { post({ t: 'descarga-error', error: String(e) }); });
  }
  function grab(a) {
    var href = a.href || '';
    if (!a.hasAttribute('download') || !/^(blob|data):/.test(href)) return false;
    send(a.getAttribute('download') || 'descarga', href);
    return true;
  }
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!grab(this)) return click.apply(this, arguments); };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (a && grab(a)) e.preventDefault();
  }, true);
})();
true;`;

export interface PageDownload {
  name: string;
  mime: string;
  base64: string;
}

/** Lee un mensaje de `DOWNLOAD_HOOK`. Devuelve null si no es una descarga válida. */
export function parseDownload(raw: string): PageDownload | { error: string } | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const msg = m as { t?: unknown; name?: unknown; data?: unknown; error?: unknown };
  if (msg.t === 'descarga-error') return { error: typeof msg.error === 'string' ? msg.error : 'Error desconocido' };
  if (msg.t !== 'descarga' || typeof msg.data !== 'string') return null;
  const found = /^data:([^;,]*)(;[^,]*)?,(.*)$/s.exec(msg.data);
  if (!found || !(found[2] ?? '').includes(';base64')) return null;
  return { name: typeof msg.name === 'string' ? msg.name : 'descarga', mime: found[1] || 'application/octet-stream', base64: found[3] ?? '' };
}

/** Nombre seguro y único para guardar una descarga (la galería reconoce las imágenes por su nombre). */
export function downloadName(name: string, mime: string, stamp: number): string {
  const clean = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w.-]+/g, '_').replace(/^[_.]+/, '').slice(-80);
  const ext = /\.[a-z0-9]{1,5}$/i.test(clean) ? '' : mime === 'image/png' ? '.png' : mime === 'image/jpeg' ? '.jpg' : mime === 'image/webp' ? '.webp' : '';
  return `${stamp}-${clean || 'descarga'}${ext}`;
}

export const isImageMime = (mime: string): boolean => /^image\/(png|jpeg|webp|gif)$/.test(mime);
