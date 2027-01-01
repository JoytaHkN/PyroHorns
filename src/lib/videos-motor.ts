/**
 * P118, etapa 1, en el teléfono: yt-dlp y ffmpeg en el Debian de la app (`linuxRun` para lo corto, `runJob` para bajar: sigue con
 * la app en segundo plano, sale en Transferencias y cuenta como trabajo en marcha para el cierre automático), la galería (Kotlin:
 * `saveMediaToGallery`) y la sesión de cada sitio (B1: cookies cifradas en el almacén seguro, se pasan a yt-dlp con `--cookies`
 * en un archivo que se borra al terminar).
 */
import { forgetWebCookies, saveMediaToGallery, webCookies } from '@pyrohorns/llama';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { runJob } from './linux-job';
import { errorSummary } from './log';
import { fileUri } from './model-files';
import {
  READY_MARK,
  WORK_DIR,
  WORK_SUBDIR,
  cookieCount,
  cookieKey,
  downloadScript,
  exitCode,
  explainError,
  finishedFiles,
  infoScript,
  installLabel,
  installScript,
  loginUrl,
  mimeOf,
  nombreParaCarpeta,
  needsLogin,
  netscapeCookies,
  parseInfo,
  parseProgress,
  phaseOf,
  progressText,
  readyCheckScript,
  siteOf,
  destinoTexto,
  type Alcance,
  type Destino,
  type Formato,
  type SavedFile,
  type VideoInfo,
} from './videos-descarga';
import { useVideos } from '@/store/videos';

export const VIDEOS_ROUTE = '/descargar-videos';

/** La carpeta de trabajo vista desde el teléfono (la de Linux de la app). */
function hostDir(): string {
  const debian = linuxState('debian');
  if (!debian.installed) throw new Error('Falta Linux (Debian): instálalo en Explorar → Instalar todo (o en la Terminal) y vuelve.');
  return `${debian.workspace}/${WORK_SUBDIR}`;
}

// P063: con los caracteres que Android no acepta en una dirección ya codificados (los nombres de yt-dlp llevan «[id]»).
const uri = (path: string) => fileUri(path);

function removePath(path: string): void {
  try {
    const f = new File(uri(path));
    if (f.exists) {
      f.delete();
      return;
    }
    const d = new Directory(uri(path));
    if (d.exists) d.delete();
  } catch {
    // se queda; la próxima descarga usa otra carpeta
  }
}

let preparing: Promise<void> | null = null;

/** Instala yt-dlp y ffmpeg la primera vez (una sola instalación aunque la pidan dos descargas). No se corta a medias (apt). */
export function ensureReady(onStatus: (text: string) => void): Promise<void> {
  preparing ??= (async () => {
    const out = await linuxRun(readyCheckScript(), false, 30);
    if (out.includes(READY_MARK)) return;
    onStatus(installLabel());
    const r = await runJob(installScript(), false, 'Instalando el descargador de videos…', undefined, undefined, { route: VIDEOS_ROUTE });
    if (r.code !== 0) throw new Error(`No se pudo instalar el descargador: ${explainError(r.output)}`);
  })().finally(() => {
    preparing = null;
  });
  return preparing;
}

// --- Sesión (B1) ---

/** ¿Hay una sesión guardada para ese sitio? */
export async function hasSession(site: string): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(cookieKey(site)).catch(() => null));
}

/** Guarda (cifradas) las cookies que el navegador de la app tiene del sitio. Devuelve cuántas. */
export async function saveSession(site: string): Promise<number> {
  const header = [webCookies(loginUrl(site)), webCookies(`https://${site}/`)].filter(Boolean).join('; ');
  if (!header.trim()) return 0;
  const file = netscapeCookies(header, site, Date.now());
  const count = cookieCount(file);
  if (count) await SecureStore.setItemAsync(cookieKey(site), file);
  return count;
}

/** Borra la sesión guardada y las cookies del navegador de la app para ese sitio. */
export async function forgetSession(site: string): Promise<void> {
  await SecureStore.deleteItemAsync(cookieKey(site)).catch(() => {});
  for (const url of [loginUrl(site), `https://${site}/`]) {
    try {
      forgetWebCookies(url);
    } catch {
      // sin navegador (escritorio): nada que borrar
    }
  }
}

/** Escribe la sesión del sitio en un archivo para yt-dlp (en la carpeta privada de la app); null si no hay. */
async function cookieFile(url: string, tag: string): Promise<{ debian: string; host: string } | null> {
  const site = siteOf(url);
  if (!site) return null;
  const text = await SecureStore.getItemAsync(cookieKey(site)).catch(() => null);
  if (!text) return null;
  const dir = hostDir();
  new Directory(uri(dir)).create({ intermediates: true, idempotent: true });
  const name = `sesion-${tag}.txt`;
  new File(uri(`${dir}/${name}`)).writeSync(text);
  return { debian: `${WORK_DIR}/${name}`, host: `${dir}/${name}` };
}

// --- Ver antes de bajar ---

export type InfoResult = { ok: true; info: VideoInfo } | { ok: false; error: string; login: boolean; site: string | null };

/** Miniatura, título, autor, duración, calidades y si es una lista, sin descargar el video (`yt-dlp -J`). Nunca lanza. */
export async function readInfo(url: string, onStatus: (text: string) => void): Promise<InfoResult> {
  const site = siteOf(url);
  const tag = `${Date.now().toString(36)}`;
  const name = `info-${tag}.json`;
  let cookies: { debian: string; host: string } | null = null;
  let dir = '';
  try {
    dir = hostDir();
    await ensureReady(onStatus);
    onStatus('Leyendo el video…');
    cookies = await cookieFile(url, `info-${tag}`);
    const out = await linuxRun(infoScript(url, `${WORK_DIR}/${name}`, cookies?.debian ?? null), false, 150);
    const f = new File(uri(`${dir}/${name}`));
    const info = parseInfo(f.exists ? f.textSync() : '', url);
    if (info) return { ok: true, info };
    return { ok: false, error: explainError(out), login: needsLogin(out), site };
  } catch (e) {
    return { ok: false, error: errorSummary(e), login: false, site };
  } finally {
    if (dir) removePath(`${dir}/${name}`);
    if (cookies) removePath(cookies.host);
  }
}

// --- Bajar ---

const stops = new Map<string, () => void>();
const stopRequested = new Set<string>();

export function stopDownload(id: string): void {
  stopRequested.add(id);
  stops.get(id)?.();
}

/** Empieza a bajar en segundo plano y devuelve el id de la descarga (su avance va en `useVideos`). */
export function startDownload(info: VideoInfo, formato: Formato, scope: Alcance, destino: Destino): string {
  const id = `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  useVideos.getState().upsert({
    id,
    url: info.url,
    site: siteOf(info.url),
    title: info.kind === 'playlist' && scope === 'todo' ? `${info.title} (${info.count})` : info.title,
    uploader: info.uploader,
    thumbnail: info.thumbnail,
    duration: info.duration,
    quality: formato.calidad,
    formato,
    destino: destinoTexto(destino, formato.calidad === 'audio'),
    scope,
    status: 'preparando',
    percent: null,
    detail: '',
    files: [],
    at: Date.now(),
  });
  void run(id, info.url, info.title, formato, scope, destino);
  return id;
}

/** Guarda un archivo terminado donde se eligió: una carpeta de la galería o una carpeta del teléfono (P044). */
async function guardar(local: string, name: string, mime: string, destino: Destino): Promise<string> {
  if (destino.tipo === 'galeria') return saveMediaToGallery(local, mime, destino.carpeta);
  let carpeta: Directory;
  try {
    carpeta = new Directory(destino.uri);
  } catch (e) {
    throw new Error(`la carpeta «${destino.nombre}» ya no está disponible (${errorSummary(e)}); elígela de nuevo`);
  }
  // Android puede guardar el archivo con otro nombre que el pedido (caracteres raros, uno igual ya existente): se usa el que de
  // verdad apareció en la carpeta, no el que se esperaba (P092).
  const antes = carpeta.list();
  const conocidos = new Set(antes.map((x) => x.uri));
  const creado = carpeta.createFile(nombreParaCarpeta(name, antes.map((x) => x.name)), mime);
  const real = carpeta.list().find((x) => x instanceof File && !conocidos.has(x.uri)) ?? creado;
  await new File(uri(local)).copy(real, { overwrite: true });
  return real.uri;
}

async function run(id: string, url: string, title: string, formato: Formato, scope: Alcance, destino: Destino): Promise<void> {
  const quality = formato.calidad;
  const patch = (change: Parameters<ReturnType<typeof useVideos.getState>['patch']>[1]) => useVideos.getState().patch(id, change);
  let cookies: { debian: string; host: string } | null = null;
  let work = '';
  try {
    const dir = hostDir();
    await ensureReady((text) => patch({ detail: text }));
    if (stopRequested.has(id)) {
      patch({ status: 'detenido', detail: '' });
      return;
    }
    work = `${dir}/${id}`;
    cookies = await cookieFile(url, id);
    patch({ status: 'bajando', detail: 'Empezando…' });
    const describe = (line: string): { percent: number | null; detail: string } | null => {
      const p = parseProgress(line);
      if (p) return { percent: p.percent, detail: progressText(p) };
      const phase = phaseOf(line);
      return phase ? { percent: null, detail: phase } : null;
    };
    let last = 0;
    const r = await runJob(
      downloadScript({ url, quality, formato, scope, dir: `${WORK_DIR}/${id}`, cookies: cookies?.debian ?? null }),
      false,
      `Bajando «${title.slice(0, 40)}»…`,
      (raw) => {
        const line = raw.trim();
        const seen = describe(line);
        if (!seen) return;
        const phase = !line.startsWith('@@p');
        // El progreso llega varias veces por segundo: se redibuja como mucho cada 0,4 s (las fases, siempre).
        const now = Date.now();
        if (!phase && now - last < 400) return;
        last = now;
        patch(phase ? { detail: seen.detail } : { percent: seen.percent, detail: seen.detail });
      },
      (cancel) => {
        stops.set(id, cancel);
        if (stopRequested.has(id)) cancel();
      },
      { route: VIDEOS_ROUTE, describe },
    );
    const stopped = r.code === 130 || stopRequested.has(id);
    patch({ status: 'guardando', detail: `Guardando en ${destinoTexto(destino, quality === 'audio')}…` });
    let names: string[] = [];
    try {
      const d = new Directory(uri(work));
      names = d.exists ? d.list().filter((f) => f instanceof File).map((f) => f.name) : [];
    } catch {
      names = [];
    }
    const saved: SavedFile[] = [];
    let saveError = '';
    for (const name of finishedFiles(names)) {
      const mime = mimeOf(name) ?? 'video/mp4';
      try {
        saved.push({ name, mime, uri: await guardar(`${work}/${name}`, name, mime, destino) });
      } catch (e) {
        saveError = `no se pudo guardar en ${destinoTexto(destino, quality === 'audio')}: ${errorSummary(e)}`;
      }
    }
    const code = stopped ? 130 : (exitCode(r.output) ?? r.code);
    if (stopped) patch({ status: 'detenido', percent: null, files: saved, detail: saved.length ? `${saved.length} guardado${saved.length === 1 ? '' : 's'} antes de detener` : '' });
    else if (code === 0 && saved.length && !saveError) patch({ status: 'listo', percent: 100, files: saved, detail: '' });
    else if (saved.length) patch({ status: 'parcial', files: saved, detail: '', error: saveError || explainError(r.output), login: needsLogin(r.output) });
    else
      patch({
        status: 'error',
        percent: null,
        detail: '',
        error: saveError || (code === 0 ? 'yt-dlp terminó sin dejar ningún archivo.' : explainError(r.output)),
        login: needsLogin(r.output),
      });
  } catch (e) {
    patch({ status: 'error', percent: null, detail: '', error: errorSummary(e) });
  } finally {
    stops.delete(id);
    stopRequested.delete(id);
    if (work) removePath(work);
    if (cookies) removePath(cookies.host);
  }
}
