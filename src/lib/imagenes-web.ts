/**
 * Descarga masiva de imágenes de una página web. Parte pura (sin red ni archivos): saca las direcciones de imágenes del HTML,
 * las vuelve absolutas, quita repetidas y da nombres de archivo únicos. Solo ve lo que trae el HTML; lo que una página
 * dibuja con JavaScript después no aparece.
 */
export const MAX_IMAGES = 500;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|svg|heic)(?:$|[?#])/i;
const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp',
  'image/bmp': 'bmp', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'image/heic': 'heic',
};

const decode = (s: string): string => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#x2F;/gi, '/').trim();

/** Dirección absoluta http(s) o null (data:, javascript:, vacías…). */
export function resolveUrl(raw: string, base: string): string | null {
  const value = decode(raw);
  if (!value || /^(data|javascript|blob|about|mailto):/i.test(value)) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

/** De un `srcset` toma la candidata más grande (por ancho `w` o densidad `x`). */
export function largestFromSrcset(srcset: string): string | null {
  let best: { url: string; score: number } | null = null;
  for (const part of srcset.split(/,\s+|,(?=\S+\s+\d)/)) {
    const bits = part.trim().split(/\s+/);
    if (!bits[0]) continue;
    const m = /^(\d+(?:\.\d+)?)[wx]$/.exec(bits[1] ?? '');
    const score = m ? Number(m[1]) : 1;
    if (!best || score > best.score) best = { url: bits[0], score };
  }
  return best?.url ?? null;
}

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`[\\s"']${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : null;
};

/** Todas las imágenes que el HTML nombra, ya absolutas y sin repetir, en orden de aparición. */
export function extractImageUrls(html: string, pageUrl: string): string[] {
  const baseTag = /<base\b[^>]*>/i.exec(html);
  const base = (baseTag && resolveUrl(attr(baseTag[0], 'href') ?? '', pageUrl)) || pageUrl;
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (raw: string | null | undefined) => {
    if (!raw) return;
    const url = resolveUrl(raw, base);
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  };

  for (const m of html.matchAll(/<(img|source|meta|link|a|video)\b[^>]*>/gi)) {
    const tag = m[0];
    const kind = (m[1] ?? '').toLowerCase();
    if (kind === 'img' || kind === 'source') {
      const srcset = attr(tag, 'srcset') ?? attr(tag, 'data-srcset');
      if (srcset) add(largestFromSrcset(srcset));
      for (const n of ['data-src', 'data-lazy-src', 'data-original', 'data-full-url', 'data-large-file', 'src']) {
        const v = attr(tag, n);
        if (v && kind === 'img') add(v);
      }
    } else if (kind === 'meta') {
      const key = (attr(tag, 'property') ?? attr(tag, 'name') ?? '').toLowerCase();
      if (/^(og:image(:url|:secure_url)?|twitter:image(:src)?)$/.test(key)) add(attr(tag, 'content'));
    } else if (kind === 'link') {
      const rel = (attr(tag, 'rel') ?? '').toLowerCase();
      if (rel === 'image_src' || rel === 'apple-touch-icon') add(attr(tag, 'href'));
    } else if (kind === 'video') {
      add(attr(tag, 'poster'));
    } else {
      const href = attr(tag, 'href');
      if (href && IMAGE_EXT.test(href)) add(href);
    }
  }
  for (const m of html.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)\s]+))\s*\)/gi)) {
    const v = m[1] ?? m[2] ?? m[3] ?? '';
    if (IMAGE_EXT.test(v)) add(v);
  }
  return out.slice(0, MAX_IMAGES);
}

/** Extensión según el tipo que dijo el servidor; si no, la de la dirección; si no, jpg. */
export function extensionFor(contentType: string | null, url: string): string {
  const type = (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (EXT_BY_TYPE[type]) return EXT_BY_TYPE[type];
  const m = /\.([a-z0-9]{3,4})(?:$|[?#])/i.exec(url.split('?')[0] ?? '');
  const ext = m?.[1]?.toLowerCase();
  return ext && Object.values(EXT_BY_TYPE).includes(ext === 'jpeg' ? 'jpg' : ext) ? (ext === 'jpeg' ? 'jpg' : ext) : 'jpg';
}

/** Huella corta (FNV-1a de 32 bits, 8 cifras hex) de una dirección: dos direcciones distintas dan nombres distintos. */
export function urlHash(url: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Nombre de archivo seguro y único por dirección: «sitio-hhhhhhhh-nombre.ext». La galería (`saveImageToGallery`, Kotlin) devuelve la imagen que
 * ya exista con el mismo nombre en vez de guardar otra: por eso el nombre lleva la huella de la dirección completa (antes llevaba la posición en
 * la lista, y dos descargas del mismo sitio repetían nombres y se perdían imágenes nuevas). La misma dirección da siempre el mismo nombre: bajarla
 * otra vez no la duplica.
 */
export function fileNameFor(url: string, ext: string, host: string): string {
  let last = '';
  try {
    last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? '');
  } catch {
    last = '';
  }
  const stem = last.replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  const site = host.replace(/^www\./, '').replace(/[^A-Za-z0-9-]+/g, '_').slice(0, 24) || 'web';
  return `${site}-${urlHash(url)}${stem ? `-${stem}` : ''}.${ext}`;
}

/** Cuántos nombres de imágenes ya guardadas se recuerdan para distinguir «nuevas» de «ya estaban». */
export const KNOWN_LIMIT = 5000;

/** Añade los nombres recién guardados a los recordados (sin repetir, los más nuevos al final, con tope). */
export function rememberSaved(known: string[], added: string[], limit = KNOWN_LIMIT): string[] {
  const fresh = new Set(added);
  return [...known.filter((n) => !fresh.has(n)), ...fresh].slice(-limit);
}

/** Resumen del contador: separa las que se guardaron ahora de las que la galería ya tenía (mismo nombre = misma dirección). */
export function savedSummary(c: { done: number; total: number; added: number; existing: number; failed: number }): string {
  return `${c.done} de ${c.total} · ${c.added} nuevas${c.existing ? ` · ${c.existing} ya estaban` : ''}${c.failed ? ` · ${c.failed} fallaron` : ''}`;
}

/**
 * ¿Se manda la cookie de la página a esta imagen? Solo al mismo sitio: el mismo nombre de equipo, o un subdominio de él (si la página es
 * «www.x.com», también «x.com» y sus subdominios). Nunca a terceros (CDN ajenos, rastreadores) y nunca por http si la página era https.
 * Sin lista de sufijos públicos: un subdominio de otro dueño bajo la misma página no se distingue (caso raro, p. ej. «www.github.io»).
 */
export function cookieAllowed(imageUrl: string, pageUrl: string): boolean {
  try {
    const img = new URL(imageUrl);
    const page = new URL(pageUrl);
    if (img.protocol !== 'https:' && img.protocol !== 'http:') return false;
    if (page.protocol === 'https:' && img.protocol !== 'https:') return false;
    const host = img.hostname.toLowerCase();
    const bases = [page.hostname.toLowerCase()];
    if (bases[0]!.startsWith('www.') && bases[0]!.split('.').length > 2) bases.push(bases[0]!.slice(4));
    return bases.some((b) => host === b || host.endsWith(`.${b}`));
  } catch {
    return false;
  }
}

/**
 * Por dónde puede navegar el navegador de captura: https siempre; http solo si la página que abriste ya era http (la escribiste así), para no
 * romperla. Nada de otros esquemas (intent:, file:, content:, javascript:…).
 */
export function browserNavAllowed(url: string, start: string): boolean {
  if (/^about:blank$/i.test(url)) return true;
  try {
    const u = new URL(url);
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && new URL(start).protocol === 'http:';
  } catch {
    return false;
  }
}

/** Acepta «ejemplo.com/galeria» sin esquema. */
export function normalizePageUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.') ? url.toString() : null;
  } catch {
    return null;
  }
}

/** gallery-dl (GPL-2.0, programa externo en Debian/Linux; no se copia ni se enlaza en la app). Versión fijada. */
export const GALLERY_DL_VERSION = '1.32.22';
export const GALLERY_DL_ID = 'gallery-dl';
/** Carpeta de salida en el teléfono (el Debian de la app la ve con «Todo el almacenamiento»). */
export const GALLERY_OUT = '/sdcard/Pictures/PyroHorns/Descargas';

const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export const galleryInstallScript = (): string =>
  `export PATH="$HOME/.local/bin:$PATH"; command -v gallery-dl >/dev/null 2>&1 || { export DEBIAN_FRONTEND=noninteractive; command -v pipx >/dev/null 2>&1 || { apt-get update && apt-get install -y --no-install-recommends python3 python3-venv pipx ca-certificates; }; pipx install gallery-dl==${GALLERY_DL_VERSION}; }`;

/** Baja con gallery-dl todo lo que ofrece esa dirección. Sin cookies ni cuentas: solo lo público. */
export function galleryRunScript(url: string, out: string): string {
  // `$HOME` debe expandirse; el resto va entre comillas simples.
  const dir = out.startsWith('$HOME/') ? `"$HOME/${out.slice(6).replace(/["`\\$]/g, '\\$&')}"` : sq(out);
  return `${galleryInstallScript()} && mkdir -p ${dir} && gallery-dl --no-input -d ${dir} ${sq(url)}`;
}

/**
 * Se inyecta en el navegador interno: baja la página hasta el final (para que cargue lo perezoso y el scroll infinito) y junta
 * todas las imágenes del DOM ya armado. Devuelve por `postMessage` un JSON `{type:'imgs', urls, page, cookie}`.
 * Solo ve lo que la página le muestra a quien la abrió; no salta protecciones.
 */
export const CAPTURE_JS = `(async function(){
  var post=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));};
  try{
    var last=-1,still=0;
    for(var i=0;i<80&&still<3;i++){
      window.scrollTo(0,document.documentElement.scrollHeight);
      post({type:'progress',text:'Recorriendo la página… '+(i+1)});
      await new Promise(function(r){setTimeout(r,700);});
      var h=document.documentElement.scrollHeight;
      still=h===last?still+1:0;last=h;
    }
    var set=[],add=function(u){if(u&&typeof u==='string')set.push(u);};
    var big=function(s){var best='',w=-1;String(s||'').split(',').forEach(function(p){var b=p.trim().split(/\\s+/);if(!b[0])return;var m=/^(\\d+(?:\\.\\d+)?)[wx]$/.exec(b[1]||'');var sc=m?parseFloat(m[1]):1;if(sc>w){w=sc;best=b[0];}});return best;};
    document.querySelectorAll('img').forEach(function(e){
      add(e.currentSrc);add(big(e.getAttribute('srcset')));
      ['data-src','data-lazy-src','data-original','data-full-url','data-large-file','src'].forEach(function(n){add(e.getAttribute(n));});
    });
    document.querySelectorAll('source').forEach(function(e){add(big(e.getAttribute('srcset')||e.getAttribute('data-srcset')));});
    document.querySelectorAll('video[poster]').forEach(function(e){add(e.poster);});
    document.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"]').forEach(function(e){add(e.content);});
    document.querySelectorAll('a[href]').forEach(function(e){if(/\\.(jpe?g|png|gif|webp|bmp|avif|heic)(\\?|#|$)/i.test(e.href))add(e.href);});
    var all=document.querySelectorAll('*'),n=Math.min(all.length,6000);
    for(var k=0;k<n;k++){var bg=getComputedStyle(all[k]).backgroundImage;if(bg&&bg.indexOf('url(')>=0){var re=/url\\((?:"([^"]+)"|'([^']+)'|([^)]+))\\)/g,m2;while((m2=re.exec(bg)))add(m2[1]||m2[2]||m2[3]);}}
    post({type:'imgs',urls:set,page:location.href,cookie:document.cookie});
  }catch(e){post({type:'error',text:String(e&&e.message||e)});}
})();true;`;

export type CaptureMessage =
  | { type: 'progress'; text: string }
  | { type: 'error'; text: string }
  | { type: 'imgs'; urls: string[]; page: string; cookie: string };

export function parseCapture(data: string): CaptureMessage | null {
  try {
    const m = JSON.parse(data) as Partial<CaptureMessage> & { urls?: unknown };
    if (m.type === 'progress' || m.type === 'error') return typeof m.text === 'string' ? { type: m.type, text: m.text } : null;
    if (m.type === 'imgs' && Array.isArray(m.urls) && typeof m.page === 'string') {
      const page = m.page;
      const seen = new Set<string>();
      const urls: string[] = [];
      for (const raw of m.urls) {
        const u = typeof raw === 'string' ? resolveUrl(raw, page) : null;
        if (u && !seen.has(u)) {
          seen.add(u);
          urls.push(u);
        }
      }
      return { type: 'imgs', urls: urls.slice(0, MAX_IMAGES), page, cookie: typeof m.cookie === 'string' ? m.cookie : '' };
    }
  } catch {
    // Mensaje ajeno: se ignora.
  }
  return null;
}
