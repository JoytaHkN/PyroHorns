// P118, etapa 1: descargar videos con yt-dlp. Las formas de `-J` y del progreso son las que dio yt-dlp 2026.12.12 en este Debian con
// videos públicos de sus propias pruebas (valores de ejemplo); las órdenes se revisan con `sh -n`.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CALIDADES,
  YTDLP,
  cleanUrl,
  cookieCount,
  cookieKey,
  downloadScript,
  exitCode,
  explainError,
  finishedFiles,
  firstUrl,
  formatArgs,
  formatDuration,
  historyToSave,
  infoScript,
  installScript,
  mimeOf,
  needsLogin,
  netscapeCookies,
  parseHistory,
  parseInfo,
  parseProgress,
  phaseOf,
  progressText,
  qualitiesFor,
  qualityLabel,
  readyCheckScript,
  siteOf,
  type Descarga,
} from '@/lib/videos-descarga';
import { HERRAMIENTAS } from '@/lib/herramientas';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const shOk = (script: string) => spawnSync('sh', ['-n', '-c', script]).status === 0;

// === Motor: versión y huella fijadas (S12-C, A2) ===
check(YTDLP.version === '2026.12.12' && /^[0-9a-f]{64}$/.test(YTDLP.sha256), 'yt-dlp con versión y SHA-256 fijados');
check(YTDLP.url === `https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP.version}/yt-dlp_linux_aarch64`, 'binario oficial aarch64 de esa misma versión');
const install = installScript();
check(install.includes(`echo "${YTDLP.sha256}  $d/yt-dlp" | sha256sum -c -`) && install.indexOf('sha256sum -c') < install.indexOf('install -m 0755'), 'se instala solo si la huella coincide');
check(install.includes('rm -rf "$d"') && install.includes('exit 1'), 'si no coincide, se borra lo bajado y falla');
check(install.includes('.yt-dlp-version') && install.includes('apt-get install -y --no-install-recommends ffmpeg'), 'recuerda la versión e instala ffmpeg si falta');
check(shOk(install) && shOk(readyCheckScript()), 'las órdenes de instalación y comprobación son shell válido');
check(readyCheckScript().includes('ffprobe') && readyCheckScript().includes(YTDLP.version), 'la comprobación mira la versión de yt-dlp y ffmpeg');
// La parte de yt-dlp, de verdad: con el binario «ya instalado» no baja nada; con la huella mala no instala.
{
  const vf = '/usr/local/bin/.yt-dlp-version';
  const only = install.slice(install.indexOf('{ ['), install.indexOf(' && { command -v ffmpeg'));
  const fake = (body: string) => spawnSync('sh', ['-c', `curl() { for a; do case "$prev" in -o) printf 'otro' > "$a";; esac; prev=$a; done; }; ${body}`], { encoding: 'utf8' });
  const wrong = fake(only.replaceAll(vf, '/tmp/no-existe-version').replaceAll('/usr/local/bin/yt-dlp', '/tmp/no-existe-yt-dlp'));
  check(wrong.status !== 0 && /no coincide/.test(wrong.stdout + wrong.stderr), 'una descarga con otra huella no se instala');
}

// === Enlaces ===
check(firstUrl('Mira este video https://www.example.com/watch?v=abc123. ¡Buenísimo!') === 'https://www.example.com/watch?v=abc123', 'saca el enlace de un texto compartido, sin el punto final');
check(firstUrl('sin enlace') === null && firstUrl('ftp://x.org/a') === null && firstUrl(null) === null, 'sin enlace web no hay botón');
check(cleanUrl('https://a.com/x y') === null && cleanUrl('--exec=rm') === null && cleanUrl('https://a.com/ok') === 'https://a.com/ok', 'solo direcciones web, sin espacios ni opciones');

// === -J (sin descargar) ===
const video = JSON.stringify({
  _type: 'video',
  id: 'abc123',
  title: 'Video de ejemplo',
  uploader: 'Canal de ejemplo',
  duration: 19,
  thumbnail: 'https://i.example.com/hq.jpg',
  extractor_key: 'Youtube',
  webpage_url: 'https://www.example.com/watch?v=abc123',
  is_live: false,
  formats: [
    { format_id: '1', vcodec: 'none', acodec: 'opus' },
    { format_id: '2', vcodec: 'avc1', height: 240 },
    { format_id: '3', vcodec: 'vp9', height: 720 },
    { format_id: '4', vcodec: 'avc1', height: 720 },
    { format_id: '5', vcodec: 'avc1', height: 144 },
  ],
});
const v = parseInfo(video, 'https://x');
check(!!v && v.kind === 'video' && v.title === 'Video de ejemplo' && v.uploader === 'Canal de ejemplo' && v.duration === 19, 'lee título, autor y duración');
check(!!v && v.thumbnail === 'https://i.example.com/hq.jpg' && v.extractor === 'Youtube' && v.count === 1, 'lee la miniatura y el sitio');
check(!!v && v.heights.join() === '720,240,144', 'alturas de video sin repetir y sin el audio');
check(!!v && qualitiesFor(v).join() === 'mejor,480,audio', 'con 720 como máximo: Mejor (720p), 480p y audio');
check(!!v && qualityLabel('mejor', v) === 'Mejor (720p)', '«Mejor» dice la resolución');
check(qualitiesFor({ heights: [2160, 1080] }).join() === 'mejor,1080,720,480,audio' && qualitiesFor({ heights: [] }).join() === 'mejor,1080,720,480,audio', '4K o sin saber: todas');
const playlist = JSON.stringify({
  _type: 'playlist',
  title: 'Lista de ejemplo',
  channel: 'Canal de ejemplo',
  playlist_count: 29,
  webpage_url: 'https://www.example.com/playlist?list=PL1',
  extractor_key: 'YoutubeTab',
  entries: [{ _type: 'url', url: 'https://www.example.com/watch?v=1', title: 'Primero', duration: 629, thumbnails: [{ url: 'https://i.example.com/a.jpg' }, { url: 'https://i.example.com/b.jpg' }] }],
});
const p = parseInfo(playlist, 'https://x');
check(!!p && p.kind === 'playlist' && p.count === 29 && p.uploader === 'Canal de ejemplo' && p.duration === null, 'una lista: cuántos trae y de quién');
check(!!p && p.thumbnail === 'https://i.example.com/b.jpg', 'la lista usa la miniatura del primero (la mayor)');
check(parseInfo('null', 'u') === null && parseInfo('', 'u') === null && parseInfo('[1]', 'u') === null, 'lo que imprime al fallar no es información');
const info = infoScript('https://www.example.com/watch?v=abc123', '/workspace/.pyrohorns/descargas-video/info-1.json', null);
check(info.includes('-J --flat-playlist') && info.includes("-- 'https://www.example.com/watch?v=abc123'") && info.includes('> \'/workspace/.pyrohorns/descargas-video/info-1.json\''), '-J a un archivo, con el enlace después de «--»');
check(shOk(info) && info.includes('--js-runtimes node'), 'shell válido y con Node para YouTube si está');
const infoC = infoScript('https://a.com/v', '/w/i.json', '/workspace/.pyrohorns/descargas-video/sesion-1.txt');
check(infoC.includes("--cookies '/workspace/.pyrohorns/descargas-video/sesion-1.txt'") && /rm -f .*sesion-1\.txt/.test(infoC), 'con sesión: --cookies y el archivo se borra');
check(shOk(infoScript("https://a.com/it's", '/w/i.json', null)), 'las comillas del enlace no rompen la orden');

// === Formato → argumentos ===
check(formatArgs('mejor').join(' ') === '-f bv*+ba/b -S res,fps,vcodec:h264,acodec:aac --merge-output-format mp4 --embed-metadata', 'Mejor: la mayor resolución, H.264/AAC a igualdad, MP4');
check(formatArgs('720').includes('res:720,fps,vcodec:h264,acodec:aac'), '720p: la mayor que no pase de 720');
check(formatArgs('480').includes('res:480,fps,vcodec:h264,acodec:aac') && formatArgs('1080').includes('res:1080,fps,vcodec:h264,acodec:aac'), '480p y 1080p');
const audio = formatArgs('audio').join(' ');
check(audio.includes('-x --audio-format mp3') && audio.includes('--embed-thumbnail') && audio.includes('--convert-thumbnails jpg'), 'Solo audio: MP3 con portada');
check(CALIDADES.map((c) => c.id).join() === 'mejor,1080,720,480,audio', 'las cinco opciones pedidas');
const dl = downloadScript({ url: 'https://a.com/v', quality: '720', scope: 'todo', dir: '/workspace/.pyrohorns/descargas-video/v1', cookies: null });
check(shOk(dl) && dl.includes("'--newline'") && dl.includes("'--progress-template'") && dl.includes("'--yes-playlist'"), 'bajar: progreso por líneas y toda la lista');
check(dl.indexOf("-- 'https://a.com/v'") > dl.indexOf("'%(title).80B [%(id)s].%(ext)s'") && dl.includes('echo "@@code $c"; exit $c'), 'el enlace va al final y se informa el código');
const first = downloadScript({ url: 'https://a.com/v', quality: 'audio', scope: 'primero', dir: '/w/d', cookies: '/w/s.txt' });
check(first.includes("'--no-playlist' '--playlist-items' '1'") && first.includes("'--cookies' '/w/s.txt'") && first.includes("rm -f '/w/s.txt'"), 'solo el primero; la sesión se borra al terminar');

// === Progreso ===
const pr = parseProgress('@@p 3145728|10485760|NA|1048576.5|7|2|5');
check(!!pr && Math.round(pr.percent ?? 0) === 30 && pr.speed === 1048576.5 && pr.eta === 7 && pr.index === 2 && pr.count === 5, 'lee bytes, velocidad, tiempo y número en la lista');
check(!!pr && progressText(pr) === '3,0 MB de 10,0 MB · 1,0 MB/s · falta 0:07 · 2 de 5', 'texto del avance');
const est = parseProgress('@@p 1024|NA|2048|NA|NA|NA|NA');
check(!!est && est.percent === 50 && est.index === null, 'sin total exacto usa el estimado');
const unknown = parseProgress('@@p 1024|NA|NA|NA|NA|NA|NA');
check(!!unknown && unknown.percent === null && parseProgress('[download] 5%') === null, 'sin tamaño no inventa porcentaje; otras líneas no son progreso');
check(phaseOf('[Merger] Merging formats into "a.mp4"') === 'Uniendo video y audio…' && phaseOf('[ExtractAudio] Destination: a.mp3') === 'Sacando el MP3…' && phaseOf('[youtube] x') === null, 'fases que se muestran');
check(formatDuration(19) === '0:19' && formatDuration(3725) === '1:02:05' && formatDuration(null) === '', 'duración legible');
check(exitCode('x\n@@code 0\n') === 0 && exitCode('@@code 1\n@@code 2') === 2 && exitCode('nada') === null, 'código de salida del guion');

// === Errores y sesión (B1) ===
const ig = 'ERROR: [Instagram] C1: Requested content is not available, rate-limit reached or login required. Use --cookies, --cookies-from-browser, --username and --password, --netrc-cmd, or --netrc (instagram) to provide account credentials';
check(needsLogin(ig) && needsLogin("ERROR: [youtube] x: Sign in to confirm you're not a bot.") && needsLogin('Sign in to confirm your age'), 'detecta cuándo hace falta iniciar sesión');
check(!needsLogin('ERROR: [youtube] x: Video unavailable') && !needsLogin('ERROR: Unsupported URL: https://a.com'), 'y cuándo no');
check(/no conoce esta página/.test(explainError('ERROR: Unsupported URL: https://a.com/x')) && /ya no está/.test(explainError('ERROR: [youtube] x: Video unavailable')), 'errores en una frase');
check(/pide iniciar sesión/.test(explainError(ig)), 'el de sesión dice qué pasa');
check(/huella/.test(explainError('algo\n@@error la descarga de yt-dlp no coincide con su huella o no se pudo bajar')), 'el fallo de instalación se explica');
check(siteOf('https://youtu.be/abc') === 'youtube.com' && siteOf('https://m.youtube.com/watch?v=1') === 'youtube.com' && siteOf('https://www.instagram.com/reel/x/') === 'instagram.com', 'el sitio de la sesión');
check(siteOf('https://www.ejemplo.com.ar/v') === 'ejemplo.com.ar' && siteOf('no') === null, 'dominios de país');
check(cookieKey('instagram.com') === 'video-sesion.instagram.com' && /^[A-Za-z0-9._-]+$/.test(cookieKey('a b/c')), 'clave válida para el almacén seguro');
const ns = netscapeCookies('sessionid=VALOR1; csrftoken=VALOR2; bad name=x; sessionid=repetida; vacio=', 'instagram.com', Date.UTC(2026, 0, 1));
const nsLines = ns.trim().split('\n');
check(nsLines[0] === '# Netscape HTTP Cookie File' && cookieCount(ns) === 3, 'formato Netscape, sin nombres inválidos ni repetidos');
check(nsLines.includes(`.instagram.com\tTRUE\t/\tTRUE\t${Date.UTC(2026, 0, 1) / 1000 + 365 * 86400}\tsessionid\tVALOR1`), 'cada cookie para el sitio y sus subdominios, por un año');

// === Archivos ===
check(finishedFiles(['a [1].mp4', 'a [1].f137.mp4', 'a [1].mp4.part', 'b.webm.ytdl', 'c.jpg', 'd [2].mp3', 'e.temp.mp4', 'f.mp4.part-Frag3']).join() === 'a [1].mp4,d [2].mp3', 'solo lo terminado');
check(mimeOf('x.mp4') === 'video/mp4' && mimeOf('x.MP3') === 'audio/mpeg' && mimeOf('x.webm') === 'video/webm' && mimeOf('x.jpg') === null, 'tipo de cada archivo (video → Películas, audio → Música)');

// === Historial ===
const d = (id: string, at: number, status: Descarga['status']): Descarga => ({ id, url: 'https://a.com', site: 'a.com', title: id, uploader: null, thumbnail: null, duration: null, quality: 'mejor', scope: 'primero', status, percent: null, detail: '', files: [], at });
const many = Array.from({ length: 120 }, (_, i) => d(`d${i}`, i, 'listo'));
const kept = historyToSave([...many, d('activa', 999, 'bajando')]);
check(kept.length === 100 && kept[0]!.id === 'd119' && !kept.some((x) => x.id === 'activa'), 'se guardan 100, lo más nuevo primero y sin lo que sigue bajando');
check(parseHistory(JSON.stringify([d('x', 1, 'bajando'), { nada: 1 }]))[0]?.status === 'detenido' && parseHistory('roto').length === 0, 'lo que quedó a medias al cerrar la app sale como detenido');

// === Pantallas ===
const note = read('src/app/note.tsx');
check(/fromOutside && !existing && sharedUrl \?/.test(note) && note.includes('label="Descargar video"') && note.includes("pathname: '/descargar-videos', params: { url: sharedUrl"), '«Descargar video» junto a «Guardar nota» si lo compartido trae un enlace');
check(note.indexOf('label="Guardar nota"') < note.indexOf('label="Descargar video"'), 'va al lado de «Guardar nota»');
const tool = HERRAMIENTAS.find((h) => h.id === 'descargar-videos');
check(!!tool && tool.categoria === 'multimedia' && tool.ruta === '/descargar-videos' && tool.requiereDebian === true, 'en Explorar → Multimedia');
check(tabIdFor('/descargar-videos') === 'explorar', 'la pantalla es de la pestaña Explorar');
const screen = read('src/app/descargar-videos.tsx');
check(screen.includes('stopDownload(d.id)') && screen.includes('Transcribir') && screen.includes('Compartir') && screen.includes('Abrir'), 'Detener, Abrir, Compartir y Transcribir');
check(screen.includes('Todo (${info.count})') && screen.includes('Solo el primero'), 'las listas preguntan si bajar todo');
const motor = read('src/lib/videos-motor.ts');
check(motor.includes('runJob(') && motor.includes("route: VIDEOS_ROUTE") && motor.includes('saveMediaToGallery('), 'baja como trabajo en segundo plano y guarda en la galería');
check(motor.includes('SecureStore.setItemAsync(cookieKey(site)') && /removePath\(cookies\.host\)/.test(motor), 'la sesión, cifrada; el archivo para yt-dlp se borra');
const kt = read('modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/PyroHornsLlamaModule.kt');
check(kt.includes('Environment.DIRECTORY_MOVIES}/$path') && kt.includes('"PyroHorns/$sub"') && kt.includes('Environment.DIRECTORY_MUSIC') && kt.includes('saveMediaToGalleryFn.runOnQueue(PyroHornsThreads.files)'), 'Kotlin: Películas/PyroHorns y Música/PyroHorns, en la cola de archivos');
check(kt.includes('Function("webCookies")') && kt.includes('Function("openMedia")') && kt.includes('Function("shareMedia")'), 'Kotlin: abrir, compartir y leer la sesión del navegador');

done();
