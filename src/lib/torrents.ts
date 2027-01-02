/**
 * Torrents dentro de la app (pedido del 2026-12-14: material y videos del estudio que se reparten por torrent): magnets, archivos .torrent
 * y buscar los de una página. Los baja aria2 dentro del Debian de la app (`runJob`). Puro: lectura de enlaces, orden de descarga y avance.
 * Úsalo solo con material que tengas derecho a bajar (el de tu instituto, libre o tuyo).
 */

export interface Source {
  /** Un enlace magnet, una dirección https a un .torrent, o la ruta de un .torrent dentro del Linux de la app. */
  uri: string;
  name: string;
}

/** «magnet:?xt=urn:btih:…»: con una huella de 40 letras o 32 de base32. */
export const isMagnet = (text: string): boolean => /^magnet:\?[^\s]*xt=urn:btih:([a-f0-9]{40}|[a-z2-7]{32})/i.test(text.trim());

/** El «código» de un torrent (su huella): 40 letras/números hexadecimales o 32 en base32, con o sin «btih:» delante. */
const HUELLA = /^(?:urn:)?(?:btih:)?([a-f0-9]{40}|[a-z2-7]{32})$/i;
export const isInfoHash = (text: string): boolean => HUELLA.test(text.trim());
/** El magnet que corresponde a una huella (aria2 busca quién la comparte por la red DHT). */
export function magnetFromHash(text: string): string | null {
  const h = HUELLA.exec(text.trim())?.[1];
  if (!h) return null;
  return `magnet:?xt=urn:btih:${h.length === 40 ? h.toLowerCase() : h.toUpperCase()}`;
}

export const isTorrentUrl = (text: string): boolean => /^https:\/\/[^\s]+$/i.test(text.trim()) && /\.torrent(\?|#|$)/i.test(text.trim());

/** El nombre que trae un magnet (`dn=`), o el comienzo de su huella. */
export function magnetName(magnet: string): string {
  const dn = /[?&]dn=([^&]+)/i.exec(magnet)?.[1];
  if (dn) {
    try {
      return decodeURIComponent(dn.replace(/\+/g, ' ')).slice(0, 90);
    } catch {
      return dn.slice(0, 90);
    }
  }
  return `Magnet ${/btih:([a-z0-9]{8})/i.exec(magnet)?.[1] ?? ''}`.trim();
}

const entity = (t: string) => t.replace(/&amp;/g, '&').replace(/&#38;/g, '&').replace(/&quot;/g, '"').replace(/&#x2F;/gi, '/');

/**
 * Lo que hay en una página: enlaces a archivos .torrent (con su dirección completa) y magnets, sin repetir. También los que estén escritos
 * como texto suelto. Solo https (un enlace sin cifrar se puede cambiar en el camino).
 */
export function findInPage(html: string, base: string): { torrents: Source[]; magnets: Source[]; pages: string[] } {
  const torrents = new Map<string, Source>();
  const magnets = new Map<string, Source>();
  const pages = new Set<string>();
  for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    const href = entity(m[1]!.trim());
    if (/^magnet:/i.test(href)) {
      if (isMagnet(href)) magnets.set(href, { uri: href, name: magnetName(href) });
      continue;
    }
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:') continue;
    if (/\.torrent$/i.test(url.pathname)) torrents.set(url.toString(), { uri: url.toString(), name: decodeURIComponent(url.pathname.split('/').pop() ?? 'archivo.torrent').replace(/\.torrent$/i, '') });
    else if (url.hostname === new URL(base).hostname && !/\.(png|jpe?g|gif|svg|css|js|ico|woff2?|pdf|zip|mp4|mkv)$/i.test(url.pathname)) pages.add(url.toString().split('#')[0]!);
  }
  for (const m of html.matchAll(/magnet:\?[^\s"'<>]+/gi)) {
    const link = entity(m[0]);
    if (isMagnet(link) && !magnets.has(link)) magnets.set(link, { uri: link, name: magnetName(link) });
  }
  return { torrents: [...torrents.values()], magnets: [...magnets.values()], pages: [...pages] };
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Donde quedan las descargas: la carpeta «Descargas» del teléfono (el Linux de la app la ve en /sdcard con «Todo el almacenamiento»). */
export const DOWNLOADS = '/sdcard/Download';
export const FILES_MARK = '@@ARCHIVOS';

/**
 * La orden que baja una fuente con aria2 (la instala si falta). Sin quedarse subiendo al terminar. Al final imprime `@@ARCHIVOS` y las
 * rutas de lo que se bajó (lo que cambió desde que empezó), para poder añadir los videos a Transmitir.
 */
export function downloadCommand(source: Source, dest = DOWNLOADS): string {
  const get = `command -v aria2c >/dev/null || { apt update && apt install -y aria2; }`;
  const run = `aria2c --seed-time=0 --summary-interval=3 --console-log-level=warn --file-allocation=none --bt-save-metadata=false -d ${quote(dest)} ${quote(source.uri)}`;
  return `${get} && mkdir -p ${quote(dest)} && touch /tmp/torrent-inicio && { ${run}; code=$?; echo ${FILES_MARK}; find ${quote(dest)} -type f -newer /tmp/torrent-inicio ! -name '*.aria2' 2>/dev/null; exit $code; }`;
}

const PLAYABLE = /\.(mp4|m4v|webm|mkv|mov|avi|ts|mp3|m4a|aac|ogg|flac|wav)$/i;

/** De las líneas de salida, los archivos que se bajaron (tras la marca) y se pueden reproducir. */
export function downloadedFiles(lines: string[]): string[] {
  const at = lines.lastIndexOf(FILES_MARK);
  if (at < 0) return [];
  return lines.slice(at + 1).map((l) => l.trim()).filter((l) => l.startsWith('/') && PLAYABLE.test(l));
}

/** La ruta de Linux (`/sdcard/…`) como dirección de archivo del teléfono. */
export const phoneUri = (guestPath: string): string => `file://${guestPath.replace(/^\/sdcard\//, '/storage/emulated/0/')}`;

export interface Progress {
  done: string;
  total: string;
  percent: number;
  speed: string;
  eta: string;
  peers: number;
}

/** Una línea de aria2: «[#2089b0 400KiB/100MiB(0%) CN:1 SD:2 DL:20KiB ETA:1h]». null si no es de avance. */
export function parseProgress(line: string): Progress | null {
  const m = /\[#\w+\s+([\d.]+\w*)\/([\d.]+\w*)\((\d+)%\)(?:\s+CN:(\d+))?(?:\s+SD:\d+)?(?:\s+DL:([\d.]+\w*))?(?:\s+ETA:(\S+))?\]/.exec(line);
  if (!m) return null;
  return { done: m[1]!, total: m[2]!, percent: Number(m[3]), peers: Number(m[4] ?? 0), speed: m[5] ?? '0B', eta: m[6] ?? '—' };
}

/** El mensaje de por qué falló, a partir de las últimas líneas. */
export function failureReason(output: string): string {
  if (/No such file|cannot open/i.test(output)) return 'No se encontró el archivo .torrent.';
  if (/Could not fetch|Name or service not known|resolve|Network is unreachable/i.test(output)) return 'Sin conexión o la dirección no responde.';
  if (/Not enough disk|No space|ENOSPC/i.test(output)) return 'No hay espacio suficiente en el teléfono.';
  if (/no peer|No peer|timeout/i.test(output)) return 'No hay quién comparta ese contenido ahora (sin semillas). Prueba más tarde.';
  // El tracker puede devolver «failure reason: …» (por ejemplo, «torrent not registered»).
  const tracker = /failure reason[:\s]+([^\n]{2,120})/i.exec(output)?.[1];
  if (tracker) return `El tracker respondió: ${tracker.trim()}`;
  const last = output.split('\n').filter((l) => /error|ERR|fail/i.test(l)).pop();
  return last ? last.slice(0, 160) : 'aria2 terminó con un error.';
}

export type State = 'espera' | 'bajando' | 'listo' | 'error';

export interface Item extends Source {
  id: string;
  state: State;
  percent: number;
  info: string;
  error?: string;
  /** Videos y audios que se bajaron (rutas de Linux). */
  files?: string[];
  /** Al terminar, sus videos pasan solos a la cola de Transmitir (pedido desde Transmitir). */
  transmitir?: boolean;
  at: number;
}

/** El siguiente que toca bajar (uno a la vez, en el orden en que se agregaron). */
export const nextToDownload = (items: Item[]): Item | undefined => (items.some((i) => i.state === 'bajando') ? undefined : items.find((i) => i.state === 'espera'));

/** Qué hacer con lo que llega desde otra app: «magnet:…», una dirección a un .torrent o la ruta de un archivo. */
export function fromIncoming(text: string): Source | null {
  const t = text.trim();
  if (isMagnet(t)) return { uri: t, name: magnetName(t) };
  const deHuella = magnetFromHash(t);
  if (deHuella) return { uri: deHuella, name: `Código ${/btih:([A-Za-z0-9]{8})/.exec(deHuella)?.[1] ?? ''}`.trim() };
  if (isTorrentUrl(t)) return { uri: t, name: decodeURIComponent(new URL(t).pathname.split('/').pop() ?? 'torrent').replace(/\.torrent$/i, '') };
  return null;
}

/**
 * Para páginas con sesión (un campus, por ejemplo): se ejecuta DENTRO de la página abierta en el navegador de la app, así usa tu sesión.
 * Manda el HTML de la página y, si se pide, el de hasta `limit` páginas enlazadas del mismo sitio.
 */
export const grabScript = (withLinks: boolean, limit = 12): string => `(async()=>{
const out=[{url:location.href,html:document.documentElement.outerHTML}];
if(${withLinks}){
const bad=/\\.(png|jpe?g|gif|svg|css|js|ico|woff2?|pdf|zip|mp4|mkv|mp3)(\\?|$)/i;
const links=[...new Set([...document.querySelectorAll('a[href]')].map(a=>a.href.split('#')[0]).filter(h=>h.startsWith(location.origin)&&!bad.test(h)&&h!==location.href))].slice(0,${limit});
for(const h of links){try{const r=await fetch(h,{credentials:'include'});out.push({url:h,html:await r.text()});}catch(e){}}
}
window.ReactNativeWebView.postMessage(JSON.stringify({type:'grab',pages:out}));
})();true;`;

/** Baja desde la página (con tu sesión) los .torrent y los devuelve en base64: el Linux de la app no tiene tu sesión. */
export const fetchScript = (urls: string[]): string => `(async()=>{
const out=[];
for(const u of ${JSON.stringify(urls)}){try{const r=await fetch(u,{credentials:'include'});const b=new Uint8Array(await r.arrayBuffer());if(r.ok&&b.length>0&&b.length<5000000){let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));out.push({url:u,b64:btoa(s)});}}catch(e){}}
window.ReactNativeWebView.postMessage(JSON.stringify({type:'files',files:out}));
})();true;`;

export type PageMessage =
  | { type: 'grab'; torrents: Source[]; magnets: Source[] }
  | { type: 'files'; files: { url: string; b64: string }[] };

/** Lo que manda la página: de las páginas leídas saca torrents y magnets (sin repetir); null si el mensaje no es de esto. */
export function parsePageMessage(raw: string): PageMessage | null {
  try {
    const d = JSON.parse(raw) as { type?: string; pages?: { url?: unknown; html?: unknown }[]; files?: { url?: unknown; b64?: unknown }[] };
    if (d.type === 'grab' && Array.isArray(d.pages)) {
      const torrents = new Map<string, Source>();
      const magnets = new Map<string, Source>();
      for (const p of d.pages) {
        if (typeof p.url !== 'string' || typeof p.html !== 'string') continue;
        const r = findInPage(p.html, p.url);
        for (const t of r.torrents) torrents.set(t.uri, t);
        for (const m of r.magnets) magnets.set(m.uri, m);
      }
      return { type: 'grab', torrents: [...torrents.values()], magnets: [...magnets.values()] };
    }
    if (d.type === 'files' && Array.isArray(d.files)) {
      return { type: 'files', files: d.files.filter((f): f is { url: string; b64: string } => typeof f.url === 'string' && typeof f.b64 === 'string') };
    }
  } catch {
    // no era de esto
  }
  return null;
}
