/**
 * P118, etapa 1: descargar videos de cualquier sitio con yt-dlp (Unlicense) en el Debian de la app. Aquí solo lo que se puede
 * probar en node: las órdenes de shell, la lectura de `yt-dlp -J`, del progreso y de los errores, y las cookies en formato Netscape.
 * La parte del teléfono (Debian, galería, historial) está en `videos-motor.ts`.
 */
import { amigable } from '@/lib/error-amigable';
import { FFMPEG_CHECK, shellQuote } from './video-texto';

/**
 * A2 (S12-C): binario oficial de una versión fija, con la huella del `SHA2-256SUMS` de su publicación (consultado el 2026-12-30;
 * coincide con el `digest` que da la API de GitHub). Si la descarga no coincide, no se instala. Se sube con cada versión de la app.
 */
export const YTDLP = {
  version: '2026.12.12',
  url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp_linux_aarch64',
  sha256: '13bfe554bc33a4c476a57f95484ddc3003a67d57381002ce2193005b84cbb81a',
  sizeMB: 39,
} as const;

export const YTDLP_BIN = '/usr/local/bin/yt-dlp';
const VERSION_FILE = '/usr/local/bin/.yt-dlp-version';
/** Carpeta de trabajo dentro de Debian (`/workspace` es la carpeta de Linux de la app: no hace falta «Todo el almacenamiento»). */
export const WORK_SUBDIR = '.pyrohorns/descargas-video';
export const WORK_DIR = `/workspace/${WORK_SUBDIR}`;

/** Lo que imprime la comprobación cuando todo está listo. */
export const READY_MARK = '@@listo';

const YTDLP_OK = `[ "$(cat ${VERSION_FILE} 2>/dev/null)" = "${YTDLP.version}" ] && [ -x ${YTDLP_BIN} ]`;

/** ¿Ya están yt-dlp (en su versión) y ffmpeg? Corta: va con `linuxRun`. */
export const readyCheckScript = (): string => `${YTDLP_OK} && ${FFMPEG_CHECK} && echo ${READY_MARK}`;

/**
 * Instala yt-dlp (versión y huella fijadas) y ffmpeg (para unir video y audio y sacar el MP3). Solo la primera vez: si ya están,
 * no descarga nada. Si la huella no coincide, borra lo bajado y sale con error sin tocar lo que había.
 */
export function installScript(): string {
  const curl = 'command -v curl >/dev/null 2>&1 || { apt-get update && apt-get install -y --no-install-recommends curl ca-certificates; }';
  const ytdlp =
    `{ ${YTDLP_OK}; } || { ${curl} && d=$(mktemp -d) && ` +
    `{ curl -fsSL --retry 8 -o "$d/yt-dlp" ${YTDLP.url} && echo "${YTDLP.sha256}  $d/yt-dlp" | sha256sum -c - && ` +
    `install -m 0755 "$d/yt-dlp" ${YTDLP_BIN} && echo "${YTDLP.version}" > ${VERSION_FILE}; }; r=$?; rm -rf "$d"; ` +
    `[ $r -eq 0 ] || { echo '@@error la descarga de yt-dlp no coincide con su huella o no se pudo bajar'; exit 1; }; }`;
  const ffmpeg = `${FFMPEG_CHECK} || apt-get install -y --no-install-recommends ffmpeg || { apt-get update && apt-get install -y --no-install-recommends ffmpeg; }`;
  return `exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive; ${ytdlp} && { ${ffmpeg}; } && ${FFMPEG_CHECK} && ${YTDLP_BIN} --version`;
}

export const installLabel = (): string => `Preparando el descargador de videos (solo la primera vez: yt-dlp ≈ ${YTDLP.sizeMB} MB y ffmpeg ≈ 115 MB)…`;

/** Node resuelve los desafíos de YouTube; si no está (APK viejo), yt-dlp sigue sin él. */
const JS_RUNTIME = 'JS=""; command -v node >/dev/null 2>&1 && JS="--js-runtimes node"';

/** Solo direcciones web; nada que el shell o yt-dlp puedan tomar por opción. */
export function cleanUrl(text: string): string | null {
  const t = text.trim();
  if (!/^https?:\/\/[^\s/$.?#][^\s]*$/i.test(t)) return null;
  try {
    const u = new URL(t);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** El primer enlace web de un texto compartido («Mira este video https://…»), sin la puntuación que lo cierra. */
export function firstUrl(text: string | null | undefined): string | null {
  const m = (text ?? '').match(/https?:\/\/[^\s<>"'«»]+/i);
  if (!m) return null;
  return cleanUrl(m[0].replace(/[).,;:!?\]]+$/, ''));
}

/** La información sin descargar (`-J`), a un archivo: puede pesar cientos de KB y `linuxRun` solo devuelve los últimos 10–20 KB. */
export function infoScript(url: string, file: string, cookies: string | null): string {
  const c = cookies ? ` --cookies ${shellQuote(cookies)}` : '';
  const f = shellQuote(file);
  return (
    `exec </dev/null; mkdir -p ${shellQuote(WORK_DIR)} || exit 1; ${JS_RUNTIME}; ` +
    `${YTDLP_BIN} -J --flat-playlist --no-warnings $JS${c} -- ${shellQuote(url)} > ${f} 2> ${f}.err; c=$?; ` +
    `tail -n 6 ${f}.err; rm -f ${f}.err${cookies ? ` ${shellQuote(cookies)}` : ''}; echo "@@code $c"`
  );
}

export type Calidad = 'mejor' | '1080' | '720' | '480' | 'audio';
export const CALIDADES: { id: Calidad; label: string }[] = [
  { id: 'mejor', label: 'Mejor' },
  { id: '1080', label: '1080p' },
  { id: '720', label: '720p' },
  { id: '480', label: '480p' },
  { id: 'audio', label: 'Solo audio (MP3)' },
];

/** P044: cómo se baja, además de la calidad. «mp4» = el que abre cualquier galería; «original» = el formato del sitio, sin convertir. */
export type Contenedor = 'mp4' | 'original';
export type FormatoAudio = 'mp3' | 'm4a' | 'opus';

export interface Formato {
  calidad: Calidad;
  contenedor: Contenedor;
  audio: FormatoAudio;
  /** Subtítulos en español o inglés, dentro del video (si el sitio los tiene). */
  subtitulos: boolean;
}

export const FORMATO_INICIAL: Formato = { calidad: 'mejor', contenedor: 'mp4', audio: 'mp3', subtitulos: false };

export const CONTENEDORES: { id: Contenedor; label: string; hint: string }[] = [
  { id: 'mp4', label: 'MP4 (compatible)', hint: 'Lo abre cualquier galería o reproductor.' },
  { id: 'original', label: 'Original del sitio', hint: 'Sin convertir (WebM o MKV); a veces más calidad.' },
];
export const FORMATOS_AUDIO: { id: FormatoAudio; label: string }[] = [
  { id: 'mp3', label: 'MP3' },
  { id: 'm4a', label: 'M4A (AAC)' },
  { id: 'opus', label: 'Opus' },
];

/** Lo guardado (la última elección) a la forma de hoy: lo que falte o no se entienda, como al principio. */
export function formatoDe(raw: unknown): Formato {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Formato, unknown>>;
  return {
    calidad: CALIDADES.some((c) => c.id === r.calidad) ? (r.calidad as Calidad) : FORMATO_INICIAL.calidad,
    contenedor: r.contenedor === 'original' ? 'original' : 'mp4',
    audio: r.audio === 'm4a' || r.audio === 'opus' ? r.audio : 'mp3',
    subtitulos: r.subtitulos === true,
  };
}

/** Resumen corto («720p · MP4 · subtítulos»), para el historial y «como la última vez». */
export function formatoTexto(f: Formato): string {
  if (f.calidad === 'audio') return `Solo audio · ${FORMATOS_AUDIO.find((a) => a.id === f.audio)?.label ?? 'MP3'}`;
  return [CALIDADES.find((c) => c.id === f.calidad)?.label ?? f.calidad, f.contenedor === 'mp4' ? 'MP4' : 'original', f.subtitulos ? 'subtítulos' : null].filter(Boolean).join(' · ');
}

/**
 * Formato pedido → argumentos de yt-dlp. Video: la mayor resolución (o la mayor que no pase de la elegida) y, en MP4, a igual
 * resolución H.264 y AAC (los que abre cualquier galería), unidos en MP4; en «original», lo que dé el sitio. Audio: MP3, M4A u
 * Opus con la portada y los datos dentro.
 */
export function formatArgs(q: Calidad, o: Partial<Omit<Formato, 'calidad'>> = {}): string[] {
  if (q === 'audio') {
    const fmt = o.audio ?? 'mp3';
    // Opus en un .opus no admite portada con ffmpeg de forma fiable: se deja sin ella.
    const portada = fmt === 'opus' ? [] : ['--embed-thumbnail', '--convert-thumbnails', 'jpg'];
    return ['-f', 'ba/b', '-x', '--audio-format', fmt, '--audio-quality', '0', ...portada, '--embed-metadata'];
  }
  const res = q === 'mejor' ? 'res' : `res:${q}`;
  const subs = o.subtitulos ? ['--write-subs', '--sub-langs', 'es.*,en.*', '--embed-subs'] : [];
  if (o.contenedor === 'original') return ['-f', 'bv*+ba/b', '-S', `${res},fps`, ...subs, '--embed-metadata'];
  return ['-f', 'bv*+ba/b', '-S', `${res},fps,vcodec:h264,acodec:aac`, '--merge-output-format', 'mp4', ...subs, '--embed-metadata'];
}

// --- Dónde se guarda (P044) ---

/** Una ruta de descarga: una carpeta de la galería (dentro de Películas o Música) o una carpeta del teléfono elegida a mano. */
export type Destino =
  | { id: string; nombre: string; tipo: 'galeria'; carpeta: string }
  | { id: string; nombre: string; tipo: 'carpeta'; uri: string };

export const DESTINO_GALERIA: Destino = { id: 'galeria', nombre: 'Galería', tipo: 'galeria', carpeta: 'PyroHorns' };

/** Nombre de carpeta para la galería: sin barras ni caracteres que Android no admite; vacío = «PyroHorns». */
export function carpetaSegura(nombre: string): string {
  const limpio = nombre.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 60);
  return limpio || 'PyroHorns';
}

/** Dónde queda, en palabras: «Películas/PyroHorns/Cursos (o Música/… si es audio)» o el nombre de la carpeta elegida. */
export function destinoTexto(d: Destino, audio?: boolean): string {
  if (d.tipo === 'carpeta') return `Carpeta «${d.nombre}»`;
  const sub = d.carpeta === 'PyroHorns' ? 'PyroHorns' : `PyroHorns/${d.carpeta}`;
  if (audio === true) return `Música/${sub}`;
  if (audio === false) return `Películas/${sub}`;
  return `Películas/${sub} (los audios, en Música)`;
}

/** El nombre visible de una carpeta elegida con el selector de Android, a partir de su content:// (lo último tras «:» o «/»). */
export function nombreDeCarpeta(uri: string): string {
  let s = uri;
  try {
    s = decodeURIComponent(uri);
  } catch {
    /* se usa tal cual */
  }
  const ult = s.split('/tree/').pop() ?? s;
  const tramo = ult.split('/document/')[0] ?? ult;
  const nombre = tramo.split(/[:/]/).filter(Boolean).pop();
  return nombre || 'Carpeta';
}

/** Las rutas guardadas, a la forma de hoy: la galería siempre primero y sin repetidas. */
export function destinosDe(raw: unknown): Destino[] {
  const out: Destino[] = [DESTINO_GALERIA];
  if (!Array.isArray(raw)) return out;
  for (const d of raw as Record<string, unknown>[]) {
    if (!d || typeof d.id !== 'string' || typeof d.nombre !== 'string' || d.id === DESTINO_GALERIA.id || out.some((x) => x.id === d.id)) continue;
    if (d.tipo === 'galeria' && typeof d.carpeta === 'string') out.push({ id: d.id, nombre: d.nombre, tipo: 'galeria', carpeta: carpetaSegura(d.carpeta) });
    else if (d.tipo === 'carpeta' && typeof d.uri === 'string' && d.uri.startsWith('content://')) out.push({ id: d.id, nombre: d.nombre, tipo: 'carpeta', uri: d.uri });
  }
  return out;
}

/** Lista o carrusel: todo, o solo el primero (o solo el video del enlace si también trae una lista). */
export type Alcance = 'todo' | 'primero';

/** Campos del progreso (los que falten salen como «NA»). */
export const PROGRESS_TEMPLATE =
  'download:@@p %(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(info.playlist_index)s|%(info.n_entries)s';

export interface DownloadPlan {
  url: string;
  quality: Calidad;
  /** Lo demás del formato (P044); sin él, MP4 compatible y MP3. */
  formato?: Partial<Omit<Formato, 'calidad'>>;
  scope: Alcance;
  /** Carpeta propia de esta descarga, dentro de Debian. */
  dir: string;
  cookies: string | null;
}

export function downloadScript(p: DownloadPlan): string {
  const args = [
    '--newline',
    '--no-warnings',
    '--no-mtime',
    '-N',
    '4',
    '--progress-template',
    PROGRESS_TEMPLATE,
    ...(p.scope === 'primero' ? ['--no-playlist', '--playlist-items', '1'] : ['--yes-playlist']),
    ...formatArgs(p.quality, p.formato),
    '-o',
    '%(title).80B [%(id)s].%(ext)s',
    ...(p.cookies ? ['--cookies', p.cookies] : []),
  ];
  const cleanup = p.cookies ? `rm -f ${shellQuote(p.cookies)}; ` : '';
  return (
    `exec 2>&1 </dev/null; mkdir -p ${shellQuote(p.dir)} && cd ${shellQuote(p.dir)} || exit 1; ${JS_RUNTIME}; ` +
    `${YTDLP_BIN} $JS ${args.map(shellQuote).join(' ')} -- ${shellQuote(p.url)}; c=$?; ${cleanup}echo "@@code $c"; exit $c`
  );
}

export interface Progress {
  /** 0–100, o null si el sitio no dice el tamaño. */
  percent: number | null;
  downloaded: number;
  total: number | null;
  /** Bytes por segundo. */
  speed: number | null;
  eta: number | null;
  index: number | null;
  count: number | null;
}

const num = (s: string | undefined): number | null => {
  if (!s || s === 'NA' || s === 'None') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** Una línea de `--progress-template`; null si es otra cosa. */
export function parseProgress(line: string): Progress | null {
  const m = line.trim().match(/^@@p (.*)$/);
  if (!m) return null;
  const [d, t, te, sp, eta, idx, cnt] = (m[1] ?? '').split('|');
  const downloaded = num(d) ?? 0;
  const total = num(t) ?? num(te);
  const percent = total && total > 0 ? Math.max(0, Math.min(100, (downloaded / total) * 100)) : null;
  return { percent, downloaded, total, speed: num(sp), eta: num(eta), index: num(idx), count: num(cnt) };
}

export function formatBytes(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1).replace('.', ',')} MB`;
  return `${(n / 1024 ** 3).toFixed(2).replace('.', ',')} GB`;
}

export function formatDuration(s: number | null | undefined): string {
  if (!s || !Number.isFinite(s) || s <= 0) return '';
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** El texto que se ve bajo la barra: «12,5 MB de 40,1 MB · 1,2 MB/s · 0:23 · 2 de 5». */
export function progressText(p: Progress): string {
  const parts: string[] = [];
  parts.push(p.total ? `${formatBytes(p.downloaded)} de ${formatBytes(p.total)}` : formatBytes(p.downloaded));
  if (p.speed) parts.push(`${formatBytes(p.speed)}/s`);
  if (p.eta !== null && p.eta > 0) parts.push(`falta ${formatDuration(p.eta)}`);
  if (p.index && p.count && p.count > 1) parts.push(`${p.index} de ${p.count}`);
  return parts.filter(Boolean).join(' · ');
}

/** Las demás líneas de yt-dlp que vale la pena mostrar (unir, convertir). */
export function phaseOf(line: string): string | null {
  if (/^\[Merger\]/.test(line)) return 'Uniendo video y audio…';
  if (/^\[ExtractAudio\]/.test(line)) return 'Sacando el MP3…';
  if (/^\[EmbedThumbnail\]/.test(line)) return 'Poniendo la portada…';
  if (/^\[(VideoConvertor|VideoRemuxer|FixupM3u8|FixupM4a)\]/.test(line)) return 'Arreglando el archivo…';
  if (/^\[download\] Downloading item (\d+) of (\d+)/.test(line)) {
    const m = line.match(/item (\d+) of (\d+)/);
    return m ? `Bajando ${m[1]} de ${m[2]}…` : null;
  }
  return null;
}

export interface VideoInfo {
  kind: 'video' | 'playlist';
  title: string;
  uploader: string | null;
  duration: number | null;
  thumbnail: string | null;
  /** Nombre del sitio según yt-dlp (Youtube, Instagram…). */
  extractor: string | null;
  url: string;
  /** Alturas de video disponibles, de mayor a menor (vacío si no se sabe, p. ej. en listas). */
  heights: number[];
  /** Elementos de la lista o del carrusel (1 si es un solo video). */
  count: number;
  isLive: boolean;
}

type Json = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function thumbOf(d: Json): string | null {
  const direct = str(d.thumbnail);
  if (direct && /^https?:/i.test(direct)) return direct;
  const list = Array.isArray(d.thumbnails) ? (d.thumbnails as Json[]) : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const u = str(list[i]?.url);
    if (u && /^https?:/i.test(u)) return u;
  }
  return null;
}

/** Lo que devuelve `yt-dlp -J --flat-playlist`. Null si no es un JSON de yt-dlp (o es `null`, lo que imprime al fallar). */
export function parseInfo(json: string, fallbackUrl: string): VideoInfo | null {
  let d: unknown;
  try {
    d = JSON.parse(json);
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const o = d as Json;
  const entries = Array.isArray(o.entries) ? (o.entries as Json[]).filter((e) => e && typeof e === 'object') : [];
  const playlist = o._type === 'playlist' || o._type === 'multi_video';
  const first = entries[0];
  const formats = Array.isArray(o.formats) ? (o.formats as Json[]) : [];
  const heights = [...new Set(formats.filter((f) => f && f.vcodec !== 'none').map((f) => n(f.height)).filter((h): h is number => !!h && h > 0))].sort((a, b) => b - a);
  const count = playlist ? (n(o.playlist_count) ?? entries.length) : 1;
  return {
    kind: playlist ? 'playlist' : 'video',
    title: str(o.title) ?? str(o.fulltitle) ?? (first ? str(first.title) : null) ?? 'Sin título',
    uploader: str(o.uploader) ?? str(o.channel) ?? str(o.creator) ?? str(o.uploader_id) ?? (first ? (str(first.uploader) ?? str(first.channel)) : null),
    duration: playlist ? null : n(o.duration),
    thumbnail: thumbOf(o) ?? (first ? thumbOf(first) : null),
    extractor: str(o.extractor_key) ?? str(o.extractor) ?? null,
    url: str(o.webpage_url) ?? fallbackUrl,
    heights,
    count,
    isLive: o.is_live === true,
  };
}

/** Las calidades que tiene sentido ofrecer: 1080/720/480 solo si el video llega a esa altura (o si no se sabe). */
export function qualitiesFor(info: Pick<VideoInfo, 'heights'>): Calidad[] {
  const max = info.heights[0] ?? 0;
  const fixed: Calidad[] = (['1080', '720', '480'] as const).filter((q) => !info.heights.length || max >= Number(q));
  // Si la mayor es justo una de ellas, «Mejor» ya es esa: no se repite.
  return ['mejor', ...fixed.filter((q) => !(info.heights.length && max === Number(q))), 'audio'];
}

export const qualityLabel = (q: Calidad, info?: Pick<VideoInfo, 'heights'>): string =>
  q === 'mejor' && info?.heights[0] ? `Mejor (${info.heights[0]}p)` : (CALIDADES.find((c) => c.id === q)?.label ?? q);

/** ¿El error dice que hace falta iniciar sesión (o que el sitio pide cookies)? */
export function needsLogin(text: string): boolean {
  return /--cookies|cookies-from-browser|login required|log ?in (to|required)|sign in to (confirm|view)|registered users|confirm your age|age[- ]restricted|inappropriate for some users|members[- ]only|private (video|account|post)|this (video|post|content) is private|you need to log ?in/i.test(text);
}

/** La causa en una frase, a partir de las últimas líneas de yt-dlp. */
export function explainError(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const err = [...lines].reverse().find((l) => /^ERROR:|^@@error/.test(l));
  const raw = (err ?? lines.filter((l) => !l.startsWith('@@')).pop() ?? '').replace(/^ERROR:\s*/, '').replace(/^@@error\s*/, '').replace(/^\[[^\]]+\]\s*[\w-]+:\s*/, '');
  if (/Unsupported URL/i.test(raw)) return 'yt-dlp no conoce esta página (la etapa 2 traerá un navegador que detecta videos).';
  if (/is not a valid URL/i.test(raw)) return 'La dirección no es válida.';
  if (/Unable to download webpage|Failed to resolve|Temporary failure in name resolution|timed out|Connection (refused|reset)/i.test(raw)) return `No hay conexión con el sitio: ${raw.slice(0, 140)}`;
  if (/HTTP Error 404|not found|does not exist|has been removed|unavailable/i.test(raw)) return `El video ya no está o no está disponible: ${raw.slice(0, 140)}`;
  if (/DRM/i.test(raw)) return 'El video tiene DRM: no se puede bajar.';
  if (needsLogin(raw)) return `El sitio pide iniciar sesión: ${raw.slice(0, 140)}`;
  return raw.slice(0, 200) || 'yt-dlp no dijo por qué.';
}

/** Código de salida que dejó el guion («@@code N»). */
export function exitCode(output: string): number | null {
  const m = output.match(/@@code (\d+)/g);
  return m ? Number(m[m.length - 1]!.slice(7)) : null;
}

// --- Archivos ---

const VIDEO_EXT: Record<string, string> = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', '3gp': 'video/3gpp', ts: 'video/mp2t', flv: 'video/x-flv' };
const AUDIO_EXT: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', opus: 'audio/ogg', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', wav: 'audio/wav' };

/**
 * El nombre con el que se crea un video en una carpeta elegida (acceso SAF de Android, P092): sin corchetes ni signos que algunos
 * proveedores cambian, y sin repetir uno que ya esté en la carpeta (se añade « (1)», « (2)»…).
 */
export function nombreParaCarpeta(name: string, existentes: string[]): string {
  const limpio = name
    .replace(/[\\/:*?"<>|#%]/g, ' ')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/\s+/g, ' ')
    .trim();
  const punto = limpio.lastIndexOf('.');
  const base = punto > 0 ? limpio.slice(0, punto).trim() || 'video' : limpio || 'video';
  const ext = punto > 0 ? limpio.slice(punto) : '';
  const usados = new Set(existentes.map((n) => n.toLowerCase()));
  let candidato = `${base}${ext}`;
  for (let n = 1; usados.has(candidato.toLowerCase()); n++) candidato = `${base} (${n})${ext}`;
  return candidato;
}

export function mimeOf(name: string): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return VIDEO_EXT[ext] ?? AUDIO_EXT[ext] ?? null;
}

/** Los archivos terminados de la carpeta de una descarga (sin trozos `.part`, formatos sueltos `.f137.mp4` ni temporales). */
export function finishedFiles(names: string[]): string[] {
  return names
    .filter((f) => !/\.(part|ytdl|temp|tmp)$/i.test(f) && !/\.part-Frag\d+/i.test(f) && !/\.f[\w-]+\.\w+$/.test(f) && !/\.temp\.\w+$/i.test(f))
    .filter((f) => mimeOf(f) !== null)
    .sort();
}

// --- Sesión (B1) ---

/** El sitio al que pertenece la sesión (las cookies de youtu.be y music.youtube.com son las de youtube.com). */
export function siteOf(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!host) return null;
  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube.com';
  const labels = host.split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');
  const last = labels[labels.length - 1]!;
  const second = labels[labels.length - 2]!;
  // ejemplo.com.ar, ejemplo.co.uk
  const take = last.length === 2 && /^(com|co|net|org|gob|gov|edu|ac|or|ne)$/.test(second) ? 3 : 2;
  return labels.slice(-take).join('.');
}

/** Dónde se abre el navegador para entrar. */
export const loginUrl = (site: string): string => (site === 'youtube.com' ? 'https://m.youtube.com/' : `https://www.${site}/`);

/** Clave del almacén seguro (solo letras, números, «.», «-» y «_»). */
export const cookieKey = (site: string): string => `video-sesion.${site.replace(/[^a-z0-9.-]/gi, '_')}`;

/**
 * Las cookies que da el navegador de la app (`nombre=valor; …`, también las HttpOnly) en el formato Netscape que lee yt-dlp.
 * El navegador no dice su caducidad: se ponen a un año (yt-dlp las manda mientras el sitio las acepte).
 */
export function netscapeCookies(header: string, site: string, now: number): string {
  const expires = Math.floor(now / 1000) + 365 * 86400;
  const lines = ['# Netscape HTTP Cookie File', '# PyroHorns: sesión guardada para yt-dlp'];
  const seen = new Set<string>();
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim().replace(/[\t\r\n]/g, '');
    if (!name || /[\s\t;,]/.test(name) || seen.has(name)) continue;
    seen.add(name);
    lines.push([`.${site}`, 'TRUE', '/', 'TRUE', String(expires), name, value].join('\t'));
  }
  return `${lines.join('\n')}\n`;
}

/** Cuántas cookies trae un archivo Netscape. */
export const cookieCount = (file: string): number => file.split('\n').filter((l) => l && !l.startsWith('#')).length;

// --- Historial ---

export interface SavedFile {
  name: string;
  /** content:// de la galería o de la carpeta elegida. */
  uri: string;
  mime: string;
}

export type DescargaEstado = 'preparando' | 'leyendo' | 'bajando' | 'guardando' | 'listo' | 'parcial' | 'error' | 'detenido';

export interface Descarga {
  id: string;
  url: string;
  site: string | null;
  title: string;
  uploader: string | null;
  thumbnail: string | null;
  duration: number | null;
  quality: Calidad;
  /** P044: el formato completo y dónde se guardó (las descargas anteriores no lo tienen). */
  formato?: Formato;
  destino?: string;
  scope: Alcance;
  status: DescargaEstado;
  percent: number | null;
  detail: string;
  files: SavedFile[];
  error?: string;
  /** El error dice que hace falta iniciar sesión. */
  login?: boolean;
  at: number;
}

export const HISTORY_MAX = 100;
export const isActive = (d: Pick<Descarga, 'status'>): boolean => d.status === 'preparando' || d.status === 'leyendo' || d.status === 'bajando' || d.status === 'guardando';

/** El historial que se guarda: solo lo terminado, lo más nuevo primero, como mucho 100. */
export function historyToSave(list: Descarga[]): Descarga[] {
  return list.filter((d) => !isActive(d)).sort((a, b) => b.at - a.at).slice(0, HISTORY_MAX);
}

export function parseHistory(raw: string | null): Descarga[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v
      .filter((d): d is Descarga => !!d && typeof d === 'object' && typeof (d as Descarga).id === 'string' && typeof (d as Descarga).url === 'string')
      .map((d) => ({ ...d, files: Array.isArray(d.files) ? d.files : [], status: isActive(d) ? 'detenido' : d.status }));
  } catch {
    return [];
  }
}

/**
 * Un error guardado en el historial, partido en lo que se dice y el detalle técnico. Los de Java o del sistema de archivos
 * («Call to function … has been rejected», «IllegalArgumentException…») no le sirven a nadie: se cuenta qué pasó y el texto original
 * queda plegado. Lo que ya está en cristiano se deja como está.
 */
export function resumenError(raw: string): { resumen: string; detalle?: string } {
  const text = raw.trim();
  // P116: si la causa es que falta Linux (Debian), eso es lo que se dice (antes quedaba escondido en el detalle técnico).
  const falta = amigable(text);
  if (/Linux \(Debian\)/.test(falta.texto)) return { resumen: falta.texto, detalle: text };
  if (!/Exception|Error:|has been rejected|java\.|kotlin\.|at [a-z.]+\(|FileSystem/i.test(text)) return { resumen: text };
  const donde = /no se pudo guardar en ([^:]+):/i.exec(text)?.[1]?.trim();
  if (/FileNotFound|Failed to determine if|is child of|Missing file|rejected|EACCES|Permission|ENOENT/i.test(text)) {
    return {
      resumen: donde
        ? `No se pudo guardar en ${donde}: Android no dejó escribir ahí. Reintenta, elige otra carpeta o usa la galería.`
        : 'No se pudo guardar el archivo en esa carpeta. Reintenta, elige otra carpeta o usa la galería.',
      detalle: text,
    };
  }
  if (/ENOSPC|No space|espacio/i.test(text)) return { resumen: 'No hay espacio suficiente en el teléfono.', detalle: text };
  return { resumen: donde ? `No se pudo guardar en ${donde}.` : 'Algo falló al guardar el video.', detalle: text };
}
