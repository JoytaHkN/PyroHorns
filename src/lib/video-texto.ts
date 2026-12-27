/**
 * Videos adjuntos al chat del Taller. Ningún agente abre un video (Claude Code tampoco: solo imágenes), así que la app saca de él lo
 * que hay, con lo que ya tiene: fotogramas repartidos y hojas de contacto 2×2 con ffmpeg en Debian, el texto de esos fotogramas con
 * su OCR y el audio con su modelo de dictado. Todo va en el mensaje (cabecera propia) para que CUALQUIER agente responda: el que ve
 * imágenes abre las hojas; el que no, usa el texto.
 * Aquí, la parte que decide y no toca el teléfono: los motores se reciben de fuera (`video-lectura.ts` los conecta) y así se prueba.
 */
import { ATTACH_DIR, cleanImageText } from './attachments';
import { STOPPED_WHY } from './imagen-texto';

/** Fotogramas por video: uno cada `max(2 s, duración / tope)`. Un video largo (> 10 min) lleva algunos más, más espaciados. */
export const VIDEO_MAX_FRAMES = 12;
export const VIDEO_MAX_FRAMES_LONG = 16;
export const VIDEO_LONG_SECONDS = 600;
export const VIDEO_MIN_STEP = 2;
/**
 * Lado largo de cada fotograma: 960 px y no 720, porque el texto de una grabación de pantalla (1280 de alto) a 720 queda en el límite
 * de lo que el OCR lee bien. Las hojas reducen cada fotograma a 720 (una hoja 2×2 de pantalla vertical: ≈ 650×1450).
 */
export const FRAME_SIDE = 960;
export const SHEET_TILE_SIDE = 720;
export const SHEET_GRID = 2;
const PER_SHEET = SHEET_GRID * SHEET_GRID;
/** Lo más que espera un mensaje por sus videos (sin contar instalar ffmpeg la primera vez): luego sale con lo que haya. */
export const VIDEO_READ_BUDGET_MS = 120_000;
/** Lo más que se espera por el OCR de un fotograma. */
export const FRAME_OCR_TIMEOUT_MS = 15_000;
/** Por debajo de este pico (dBFS) es silencio: es el mismo umbral con el que el dictado descarta un tramo (pico 300 de 32768). */
export const AUDIO_MIN_DB = -41;
/** El volumen se mide en los primeros 10 minutos: basta para saber si hay voz y no tarda en un video largo. */
export const VOLUME_SECONDS = 600;
/** Topes del apartado de videos: el texto en pantalla de un video, su audio y todo el apartado. */
export const VIDEO_TEXT_CAP = 6000;
export const AUDIO_TEXT_CAP = 4000;
export const VIDEO_TEXT_TOTAL = 14000;
/** Cada cuánto se mira cuántos fotogramas van (para la franja de adjuntos). */
export const POLL_MS = 800;

/**
 * ffmpeg de Debian 13 (arm64, `--no-install-recommends`) en un Debian recién puesto: 196 paquetes, medido el 2026-12-27 con las
 * versiones del historial de apt (`dpkg-query` + `apt-cache show`): ≈ 110 MiB de descarga y ≈ 391 MiB en disco.
 */
export const FFMPEG_SIZE = { downloadMB: 115, diskMB: 400 } as const;
export const FFMPEG_CHECK = 'command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1';
/** Instalación de ffmpeg (paquete oficial de Debian, firmado por apt): primero sin `update` (más rápido si las listas están al día). */
export const FFMPEG_INSTALL_SCRIPT = `exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive; ${FFMPEG_CHECK} && exit 0; apt-get install -y --no-install-recommends ffmpeg || { apt-get update && apt-get install -y --no-install-recommends ffmpeg; }; ${FFMPEG_CHECK}`;
export const ffmpegInstallLabel = (): string =>
  `Instalando ffmpeg en Debian para leer el video (solo la primera vez: ≈ ${FFMPEG_SIZE.downloadMB} MB de descarga y ≈ ${FFMPEG_SIZE.diskMB} MB en disco)…`;

/** Carpeta (relativa al proyecto) con los fotogramas, las hojas y lo leído de un video adjunto. */
export const framesDir = (name: string): string => `${ATTACH_DIR}/${name}.fotogramas`;
export const CANCEL_FILE = '.cancelar';
export const CACHE_FILE = 'lectura.json';
export const frameFile = (n: number): string => `f_${String(n).padStart(2, '0')}.jpg`;
export const sheetFile = (n: number): string => `hoja_${String(n).padStart(2, '0')}.jpg`;
export const isFrameFile = (name: string): boolean => /^f_\d{2,}\.jpg$/.test(name);

/** Comillas de shell (los nombres de adjunto ya son seguros; la carpeta del proyecto puede llevar espacios). */
export const shellQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * La carpeta del proyecto como la ve Debian, desde la del teléfono: `/workspace/…` vive en la carpeta de Linux de la app y el
 * almacenamiento compartido es `/sdcard` (solo con «Todo el almacenamiento», S3). Null si Debian no la ve.
 */
export function debianPath(host: string, workspace: string): string | null {
  const under = (base: string) => !!base && (host === base || host.startsWith(`${base}/`));
  if (under(workspace)) return `/workspace${host.slice(workspace.length)}`;
  if (under('/workspace') || under('/sdcard')) return host;
  if (under('/storage/emulated/0')) return `/sdcard${host.slice('/storage/emulated/0'.length)}`;
  return null;
}

/** 7 → «00:07», 75 → «01:15», 3725 → «1:02:05». */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
}

export interface FramePlan {
  /** Segundos entre fotogramas (0 si no se sabe la duración). */
  step: number;
  /** En qué segundo se saca cada fotograma: a mitad de cada tramo (el primer instante suele ser una transición). */
  times: number[];
}

export function framePlan(duration: number | null): FramePlan {
  if (!duration || !Number.isFinite(duration) || duration <= 0) return { step: 0, times: [0] };
  const max = duration > VIDEO_LONG_SECONDS ? VIDEO_MAX_FRAMES_LONG : VIDEO_MAX_FRAMES;
  const step = Math.max(VIDEO_MIN_STEP, Math.ceil(duration / max));
  const count = Math.max(1, Math.min(max, Math.ceil(duration / step)));
  const last = Math.max(0, duration - 0.1);
  const times = Array.from({ length: count }, (_, i) => Math.round(Math.min(last, (i + 0.5) * step) * 100) / 100);
  return { step, times: times.filter((t, i) => i === 0 || t > times[i - 1]!) };
}

export interface Probe {
  duration: number | null;
  width: number | null;
  height: number | null;
  video: boolean;
  audio: boolean;
}

/** Lo que dice `ffprobe -of default=nw=1` (`probeScript`): duración, tamaño (girado si el video lo pide) y qué pistas trae. */
export function parseProbe(out: string): Probe {
  const p: Probe = { duration: null, width: null, height: null, video: false, audio: false };
  let current = '';
  let rotation = 0;
  for (const raw of out.split('\n')) {
    const [key = '', value = ''] = raw.trim().split('=', 2);
    if (key === 'codec_type') {
      current = value;
      if (value === 'video') p.video = true;
      if (value === 'audio') p.audio = true;
    } else if (key === 'width' && current === 'video' && p.width === null) p.width = Number(value) || null;
    else if (key === 'height' && current === 'video' && p.height === null) p.height = Number(value) || null;
    else if (key === 'rotation' && current === 'video') rotation = Number(value) || 0;
    else if (key === 'duration') {
      const d = Number(value);
      if (Number.isFinite(d) && d > 0) p.duration = d;
    }
  }
  if (Math.abs(rotation) % 180 === 90) [p.width, p.height] = [p.height, p.width];
  return p;
}

/** El pico de volumen (dBFS) que mide `volumedetect`; -Infinity si es silencio digital; null si no se midió. */
export function parseVolume(out: string): number | null {
  const m = out.match(/max_volume:\s*(-?inf|-?\d+(?:\.\d+)?)\s*dB/);
  if (!m) return null;
  return /inf/.test(m[1]!) ? -Infinity : Number(m[1]);
}

/** La primera orden: ¿hay ffmpeg?, ¿está el archivo? y ffprobe. */
export function probeScript(project: string, name: string): string {
  return [
    `cd ${shellQuote(project)} 2>/dev/null || { echo @@nodir; exit 3; }`,
    `${FFMPEG_CHECK} || { echo @@noffmpeg; exit 5; }`,
    `V=${shellQuote(`${ATTACH_DIR}/${name}`)}`,
    '[ -f "$V" ] || { echo @@nofile; exit 4; }',
    'ffprobe -v error -show_entries format=duration:stream=codec_type,width,height:stream_side_data=rotation -of default=nw=1 "$V"',
  ].join('\n');
}

/**
 * La segunda: mide el volumen (si hay audio), saca cada fotograma buscando su segundo (no decodifica el video entero) y arma las
 * hojas. Con `nice` y un hilo, para no recalentar el teléfono. Entre fotograma y fotograma mira si la app pidió parar (archivo
 * `.cancelar`): las hojas se arman igual con los que haya. Cada fotograma se escribe aparte y se renombra al terminar, así la app
 * nunca cuenta uno a medias.
 */
export function extractScript(project: string, name: string, plan: FramePlan, audio: boolean): string {
  const scale = (side: number) => `scale=w='min(${side},iw)':h='min(${side},ih)':force_original_aspect_ratio=decrease`;
  const ff = 'nice -n 19 ffmpeg -nostdin -hide_banner -threads 1 -filter_threads 1';
  return [
    `cd ${shellQuote(project)} || exit 3`,
    `V=${shellQuote(`${ATTACH_DIR}/${name}`)}`,
    `D=${shellQuote(framesDir(name))}`,
    'mkdir -p "$D" && rm -f "$D"/f_*.jpg "$D"/hoja_*.jpg "$D"/tmp.jpg "$D"/' + CACHE_FILE + ' || exit 6',
    ...(audio ? [`${ff} -i "$V" -t ${VOLUME_SECONDS} -vn -sn -dn -af volumedetect -f null - 2>&1 </dev/null | grep -E 'max_volume' | sed 's/^.*\\] /@@/'`] : []),
    'n=0',
    `for t in ${plan.times.join(' ')}; do`,
    `  [ -e "$D/${CANCEL_FILE}" ] && { echo @@cortado; break; }`,
    `  ${ff} -v error -ss "$t" -i "$V" -frames:v 1 -an -sn -dn -vf "${scale(FRAME_SIDE)}" -q:v 3 -y "$D/tmp.jpg" </dev/null && [ -s "$D/tmp.jpg" ] && n=$((n+1)) && mv "$D/tmp.jpg" "$D/$(printf 'f_%02d.jpg' "$n")" && echo "@@f $n $t"`,
    'done',
    'rm -f "$D/tmp.jpg"',
    `[ "$n" -gt 0 ] && ${ff} -v error -i "$D/f_%02d.jpg" -vf "${scale(SHEET_TILE_SIDE)},tile=${SHEET_GRID}x${SHEET_GRID}:padding=6:margin=6:color=white" -q:v 3 -y "$D/hoja_%02d.jpg" </dev/null && echo "@@hojas $(ls "$D" | grep -c '^hoja_')"`,
    'echo @@fin',
  ].join('\n');
}

export interface Extracted {
  frames: { n: number; at: number }[];
  sheets: number;
  volume: number | null;
  cut: boolean;
  finished: boolean;
}

export function parseExtract(out: string): Extracted {
  const frames: { n: number; at: number }[] = [];
  let sheets = 0;
  for (const line of out.split('\n')) {
    const f = line.match(/^@@f (\d+) ([\d.]+)$/);
    if (f) frames.push({ n: Number(f[1]), at: Number(f[2]) });
    const h = line.match(/^@@hojas (\d+)$/);
    if (h) sheets = Number(h[1]);
  }
  return { frames, sheets, volume: parseVolume(out), cut: /^@@cortado$/m.test(out), finished: /^@@fin$/m.test(out) };
}

export type AudioKind = 'none' | 'silent' | 'text' | 'empty' | 'nomodel' | 'skipped' | 'error';

export interface VideoFrame {
  file: string;
  at: number;
  text: string | null;
  why?: string;
}

/** Lo que la app sacó de un video. Se guarda en su carpeta (`lectura.json`) para no repetirlo (p. ej., en el relevo). */
export interface VideoRead {
  name: string;
  size: number | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  step: number;
  planned: number;
  frames: VideoFrame[];
  sheets: string[];
  audio: { kind: AudioKind; text?: string; note?: string; db?: number; until?: number };
  /** Por qué no hay fotogramas (sin ffmpeg, archivo dañado…). */
  why?: string;
  notes: string[];
  /** Se leyó entero (sin tope de tiempo ni «Enviar ya»): solo así se reutiliza. */
  complete: boolean;
}

export const reasonOf = (e: unknown): string => (e instanceof Error && e.message ? e.message : String(e)).replace(/\s+/g, ' ').trim().slice(0, 160);

const emptyRead = (name: string, size: number | null): VideoRead => ({
  name, size, duration: null, width: null, height: null, step: 0, planned: 0, frames: [], sheets: [], audio: { kind: 'skipped' }, notes: [], complete: true,
});

/** Lo guardado de una lectura anterior del mismo archivo (mismo nombre y tamaño), si estaba completa. */
export function parseCache(raw: string | null, name: string, size: number | null): VideoRead | null {
  if (!raw || size === null) return null;
  try {
    const r = JSON.parse(raw) as Partial<VideoRead> & { v?: number };
    if (r.v !== 1 || r.name !== name || r.size !== size || r.complete !== true || !Array.isArray(r.frames) || !Array.isArray(r.sheets) || !r.audio) return null;
    const read = { ...r } as VideoRead & { v?: number };
    delete read.v;
    return read;
  } catch {
    return null;
  }
}

/** Lo que hace falta del teléfono. `run` devuelve «código\nsalida» (como `linuxRun`). Las carpetas son relativas al proyecto. */
export interface VideoEngine {
  run: (script: string, seconds: number) => Promise<string>;
  /** Instala ffmpeg: null si quedó puesto; si no, el motivo. Sin esto no se instala. */
  install?: (progress: (label: string) => void, stopped: () => boolean) => Promise<string | null>;
  frameCount: (dir: string) => number;
  cancel: (dir: string) => void;
  uncancel: (dir: string) => void;
  remove: (dir: string) => void;
  size: (name: string) => number | null;
  readCache: (dir: string) => string | null;
  writeCache: (dir: string, json: string) => void;
  /** OCR de los fotogramas (rutas relativas), en orden; los que no se leen traen el motivo. */
  ocr: (files: string[], label: (index: number, total: number) => string, progress: (label: string) => void, stopped: () => boolean) => Promise<{ text: string | null; why?: string }[]>;
  dictationReady: () => boolean;
  transcribe: (name: string, onPart: (done: number, total: number, seconds: number) => void, stopped: () => boolean) => Promise<string>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

export interface VideoReadOptions {
  progress?: (label: string) => void;
  /** «Enviar ya» o se salió de la pantalla: se para lo que quede y se envía con lo que haya. */
  stopped?: () => boolean;
  /** Instalar ffmpeg si falta (al enviar desde el Taller sí; en el relevo no: haría esperar minutos). */
  install?: boolean;
  budgetMs?: number;
  /** Por qué Debian no ve el proyecto (sin Debian, carpeta fuera de su alcance…), si `project` es null. */
  unavailable?: string;
}

const NO_FFMPEG = 'ffmpeg no está instalado en Debian (se instala solo al enviar un video desde el Taller, o en «Instalar todo»)';

async function safeRun(engine: VideoEngine, script: string, seconds: number): Promise<string> {
  try {
    return String(await engine.run(script, seconds));
  } catch (e) {
    return `999\n@@error ${reasonOf(e)}`;
  }
}

const runError = (out: string): string | null => out.match(/^@@error (.*)$/m)?.[1] ?? null;
const lastLines = (out: string): string =>
  out.split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith('@@')).slice(-2).join(' ').slice(0, 160);

interface Shared {
  /** Fin de todo (se corre si hubo que instalar ffmpeg: eso no cuenta). */
  end: number;
  /** Motivo por el que no hay ffmpeg (para no reintentar con cada video). */
  tools?: string;
}

async function readVideo(name: string, project: string | null, engine: VideoEngine, o: Required<Omit<VideoReadOptions, 'budgetMs'>>, shared: Shared, left: number, tag: string): Promise<VideoRead> {
  const dir = framesDir(name);
  const size = engine.size(name);
  const cached = parseCache(engine.readCache(dir), name, size);
  if (cached) return cached;
  const r = emptyRead(name, size);
  const started = engine.now();
  // Lo que le toca a este video del tiempo que queda (se reparte entre los que faltan).
  const deadline = () => started + (shared.end - started) / left;
  const late = (at = deadline()) => o.stopped() || engine.now() >= at;
  const cutNote = () => (o.stopped() ? 'se pidió enviar ya' : `se acabó el tiempo de lectura (${Math.round(VIDEO_READ_BUDGET_MS / 1000)} s por mensaje)`);

  // 1. ¿Hay ffmpeg y el archivo? Duración, tamaño y pistas.
  let probe: Probe | null = null;
  if (!project) r.why = o.unavailable;
  else if (shared.tools) r.why = shared.tools;
  else {
    o.progress(`${tag}Mirando el video…`);
    let out = await safeRun(engine, probeScript(project, name), 30);
    if (out.includes('@@noffmpeg')) {
      if (o.install && engine.install) {
        const before = engine.now();
        o.progress(`${tag}${ffmpegInstallLabel()}`);
        const failed = await engine.install((l) => o.progress(`${tag}${l}`), o.stopped).catch((e: unknown) => reasonOf(e));
        shared.end += engine.now() - before;
        if (failed) shared.tools = `no se pudo instalar ffmpeg en Debian (${failed})`;
        else out = await safeRun(engine, probeScript(project, name), 30);
      } else shared.tools = NO_FFMPEG;
      if (!shared.tools && out.includes('@@noffmpeg')) shared.tools = NO_FFMPEG;
      if (shared.tools) r.why = shared.tools;
    }
    if (!r.why) {
      const error = runError(out);
      if (error) r.why = error;
      else if (out.includes('@@nodir')) r.why = 'Debian no encuentra la carpeta del proyecto';
      else if (out.includes('@@nofile')) r.why = 'el archivo no está en la carpeta de adjuntos';
      else {
        probe = parseProbe(out);
        if (!probe.video) r.why = `ffprobe no encontró imagen en el archivo (¿está dañado o es solo audio?)${lastLines(out) ? `: ${lastLines(out)}` : ''}`;
      }
    }
  }
  if (probe) {
    r.duration = probe.duration;
    r.width = probe.width;
    r.height = probe.height;
  }

  // 2. Fotogramas y hojas (y el volumen), mirando cuántos van para la franja; al llegar a su parte del tiempo, se para.
  let volume: number | null = null;
  if (probe?.video) {
    const plan = framePlan(probe.duration);
    r.step = plan.step;
    r.planned = plan.times.length;
    const extractEnd = engine.now() + (deadline() - engine.now()) * 0.4;
    engine.uncancel(dir);
    const res: { out: string | null } = { out: null };
    const job = safeRun(engine, extractScript(project!, name, plan, probe.audio), Math.max(10, Math.ceil((extractEnd - engine.now()) / 1000) + 15)).then((x) => {
      res.out = x;
    });
    let asked = false;
    while (res.out === null) {
      await Promise.race([job, engine.sleep(POLL_MS)]);
      if (res.out !== null) break;
      o.progress(`${tag}Sacando fotogramas del video: ${Math.min(engine.frameCount(dir) + 1, plan.times.length)} de ${plan.times.length}…`);
      if (!asked && late(extractEnd)) {
        engine.cancel(dir);
        asked = true;
      }
    }
    engine.uncancel(dir);
    const out = res.out ?? '';
    const ex = parseExtract(out);
    volume = ex.volume;
    r.frames = ex.frames.map((f) => ({ file: frameFile(f.n), at: f.at, text: null }));
    r.sheets = Array.from({ length: ex.sheets }, (_, i) => sheetFile(i + 1));
    if (!r.frames.length) {
      engine.remove(dir);
      const error = runError(out);
      r.why = `no se pudo sacar ningún fotograma${error ? ` (${error})` : asked ? ` (${cutNote()})` : lastLines(out) ? `: ${lastLines(out)}` : ''}`;
      r.complete = false;
    } else if (r.frames.length < plan.times.length && (asked || ex.cut || !ex.finished)) {
      r.complete = false;
      r.notes.push(`Se sacaron ${r.frames.length} de ${plan.times.length} fotogramas: ${cutNote()}.`);
    }
  } else r.complete = false;

  // 3. El texto de los fotogramas (OCR). Si luego hay voz que transcribir, se le deja parte del tiempo.
  const hasAudio = probe ? probe.audio : null;
  const silent = volume !== null && volume < AUDIO_MIN_DB;
  const voice = hasAudio !== false && !silent && engine.dictationReady();
  if (r.frames.length) {
    const ocrEnd = voice ? engine.now() + (deadline() - engine.now()) * 0.6 : deadline();
    const texts = await engine
      .ocr(r.frames.map((f) => `${dir}/${f.file}`), (i, n) => `${tag}Leyendo el texto del video: fotograma ${i + 1} de ${n}…`, o.progress, () => late(ocrEnd))
      .catch((e: unknown) => r.frames.map(() => ({ text: null, why: `no se pudo leer (${reasonOf(e)})` })));
    r.frames.forEach((f, i) => {
      f.text = texts[i]?.text ?? null;
      if (texts[i]?.why) f.why = texts[i]!.why;
    });
    if (r.frames.some((f) => f.why === STOPPED_WHY)) r.complete = false;
  }

  // 4. El audio: sin pista, en silencio, sin modelo de dictado o transcrito (hasta donde dé el tiempo).
  if (hasAudio === false) r.audio = { kind: 'none' };
  else if (silent) r.audio = { kind: 'silent', db: volume! };
  else if (!engine.dictationReady()) r.audio = { kind: 'nomodel', ...(hasAudio === null ? { note: 'no se pudo comprobar si tiene audio' } : {}) };
  else if (late()) {
    r.audio = { kind: 'skipped', note: cutNote() };
    r.complete = false;
  } else {
    o.progress(`${tag}Transcribiendo el audio del video…`);
    let done = 0;
    let total = 0;
    let seconds = 0;
    try {
      const text = await engine.transcribe(
        name,
        (d, t, s) => {
          done = d;
          total = t;
          seconds = s;
          if (d < t) o.progress(`${tag}Transcribiendo el audio del video: tramo ${d + 1} de ${t}…`);
        },
        () => late(),
      );
      const until = total && done < total ? (seconds * done) / total : undefined;
      if (until !== undefined) r.complete = false;
      const clean = cleanImageText(text, AUDIO_TEXT_CAP);
      r.audio = clean
        ? { kind: 'text', text: clean, ...(until !== undefined ? { until, note: cutNote() } : {}) }
        : until !== undefined
          ? { kind: 'skipped', note: cutNote() }
          : { kind: 'empty' };
    } catch (e) {
      const why = reasonOf(e);
      // Sin ffmpeg no se sabía si había audio: el decodificador lo dice.
      r.audio = hasAudio === null && /no trae audio|No se oyó/i.test(why) ? { kind: 'none' } : { kind: 'error', note: why };
    }
  }

  if (r.complete && probe?.video && r.frames.length) {
    try {
      engine.writeCache(dir, JSON.stringify({ v: 1, ...r }));
    } catch {
      // sin guardar: la próxima vez se vuelve a leer
    }
  }
  return r;
}

/**
 * Lee los videos de un mensaje, uno tras otro, en el tiempo del mensaje (`VIDEO_READ_BUDGET_MS`, repartido entre ellos; instalar
 * ffmpeg la primera vez no cuenta). Nunca lanza: cada video trae lo que se pudo y por qué no lo demás, y el mensaje sale igual.
 */
export async function readVideos(names: string[], project: string | null, engine: VideoEngine, opts: VideoReadOptions = {}): Promise<VideoRead[]> {
  const o = {
    progress: opts.progress ?? (() => {}),
    stopped: opts.stopped ?? (() => false),
    install: !!opts.install,
    unavailable: opts.unavailable ?? 'Debian no ve la carpeta del proyecto',
  };
  const shared: Shared = { end: engine.now() + (opts.budgetMs ?? VIDEO_READ_BUDGET_MS) };
  const out: VideoRead[] = [];
  for (const [i, name] of names.entries()) {
    const tag = names.length > 1 ? `Video ${i + 1} de ${names.length}: ` : '';
    try {
      out.push(await readVideo(name, project, engine, o, shared, names.length - i, tag));
    } catch (e) {
      out.push({ ...emptyRead(name, null), complete: false, why: `no se pudo leer (${reasonOf(e)})` });
    }
  }
  return out;
}

const norm = (line: string): string => line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * El texto en pantalla por tiempo: de cada fotograma, solo las líneas que no estaban en el anterior (una pantalla que no cambia no
 * repite su texto 12 veces). Las comparaciones ignoran mayúsculas, espacios y signos (el OCR varía un poco de un fotograma a otro).
 */
export function screenText(frames: VideoFrame[], cap = VIDEO_TEXT_CAP): string {
  const out: string[] = [];
  let prev = new Set<string>();
  let skipped = 0;
  for (const f of frames) {
    const at = `[${clock(f.at)}]`;
    if (f.text === null) {
      if (f.why === STOPPED_WHY) skipped++;
      else out.push(`${at} (sin texto legible)`);
      prev = new Set();
      continue;
    }
    const lines = cleanImageText(f.text, cap).split('\n').map((l) => l.trim()).filter((l) => norm(l));
    const current = new Set(lines.map(norm));
    const seen = new Set<string>();
    const fresh = lines.filter((l) => {
      const k = norm(l);
      if (prev.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    out.push(fresh.length ? `${at} ${fresh.join('\n')}` : `${at} (mismo texto que el anterior)`);
    prev = current;
  }
  if (skipped) out.push(`(${skipped} ${skipped === 1 ? 'fotograma quedó' : 'fotogramas quedaron'} sin leer: ${STOPPED_WHY.replace(/^no se leyó \((.*)\)$/, '$1')})`);
  const text = out.join('\n');
  return text.length > cap ? `${text.slice(0, cap).trimEnd()}\n… (texto recortado)` : text;
}

function audioLine(a: VideoRead['audio']): string {
  switch (a.kind) {
    case 'none':
      return 'Audio: el video no tiene pista de audio.';
    case 'silent':
      return `Audio: sin voz (silencio: el pico de volumen es ${Number.isFinite(a.db) ? `${a.db} dB` : '-∞ dB'}). No hay nada que transcribir.`;
    case 'text':
      return `Audio (transcrito con el dictado de la app${a.until !== undefined ? `, solo hasta ${clock(a.until)}: ${a.note}` : ''}):\n${cleanImageText(a.text ?? '', AUDIO_TEXT_CAP)}`;
    case 'empty':
      return 'Audio: tiene sonido, pero el dictado no reconoció voz (música, ruido o voz muy baja).';
    case 'nomodel':
      return `Audio: no se transcribió: el modelo de dictado no está instalado (Perfil → Voz y dictado)${a.note ? `; ${a.note}` : ''}.`;
    case 'skipped':
      return `Audio: no se transcribió (${a.note ?? 'sin tiempo'}).`;
    case 'error':
      return `Audio: no se pudo transcribir (${a.note ?? 'error'}).`;
  }
}

/** El apartado de un video en el mensaje: ruta, duración, hojas y fotogramas, el texto por tiempo, el audio y los avisos. */
export function videoEntry(r: VideoRead, cap = VIDEO_TEXT_CAP): string {
  const dir = framesDir(r.name);
  const head = [
    `[${ATTACH_DIR}/${r.name}]`,
    r.duration ? `dura ${clock(r.duration)}` : null,
    r.width && r.height ? `${r.width}×${r.height}` : null,
    r.frames.length ? `${r.frames.length} ${r.frames.length === 1 ? 'fotograma' : 'fotogramas'}${r.step ? ` (uno cada ${r.step} s)` : ''}` : null,
  ].filter(Boolean);
  const lines = [head.join(' · ')];
  if (r.why) lines.push(`Sin fotogramas: ${r.why}.`);
  if (r.sheets.length) {
    lines.push(`Hojas de contacto (${SHEET_GRID}×${SHEET_GRID} fotogramas cada una, de izquierda a derecha y de arriba abajo):`);
    r.sheets.forEach((s, k) => {
      const times = r.frames.slice(k * PER_SHEET, (k + 1) * PER_SHEET).map((f) => clock(f.at));
      lines.push(`${dir}/${s} → ${times.join(', ')}`);
    });
  }
  if (r.frames.length) lines.push(`Fotogramas sueltos (más nítidos): ${dir}/${r.frames[0]!.file}${r.frames.length > 1 ? ` … ${r.frames[r.frames.length - 1]!.file}` : ''}`);
  if (r.frames.length) lines.push('Texto en pantalla por tiempo (OCR de la app; de cada fotograma, solo lo que no estaba en el anterior):', screenText(r.frames, cap));
  lines.push(audioLine(r.audio));
  lines.push(...r.notes);
  return lines.join('\n');
}

/** El apartado de todos los videos de un mensaje (va tras `VIDEO_HEADER`), con su tope total. */
export function videoTextBlock(reads: VideoRead[]): string {
  let left = VIDEO_TEXT_TOTAL;
  return reads
    .map((r) => {
      if (left <= 0) return `[${ATTACH_DIR}/${r.name}] (lo sacado de los videos anteriores ya llenó el mensaje; las hojas de este están en ${framesDir(r.name)}/)`;
      const entry = videoEntry(r, Math.min(VIDEO_TEXT_CAP, left));
      const text = entry.length > left ? `${entry.slice(0, left).trimEnd()}\n… (recortado)` : entry;
      left -= text.length;
      return text;
    })
    .join('\n\n');
}
