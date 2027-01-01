// P044: en cada descarga se elige el formato y dónde guardarla; se recuerda lo de la última vez y las rutas quedan guardadas.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DESTINO_GALERIA,
  FORMATO_INICIAL,
  carpetaSegura,
  destinoTexto,
  destinosDe,
  downloadScript,
  formatArgs,
  formatoDe,
  formatoTexto,
  nombreDeCarpeta,
} from '@/lib/videos-descarga';
import { useVideosPrefs } from '@/store/videos-prefs';
import { check, done } from './helpers';

// Formato → yt-dlp.
check(formatArgs('720').join(' ') === formatArgs('720', {}).join(' '), 'sin opciones, como antes (MP4 compatible)');
const orig = formatArgs('1080', { contenedor: 'original' }).join(' ');
check(orig.includes('-S res:1080,fps') && !orig.includes('h264') && !orig.includes('--merge-output-format'), 'original: sin forzar H.264 ni MP4');
const subs = formatArgs('mejor', { subtitulos: true }).join(' ');
check(subs.includes('--write-subs --sub-langs es.*,en.* --embed-subs') && subs.includes('--merge-output-format mp4'), 'subtítulos en español o inglés, dentro del MP4');
check(!formatArgs('mejor').includes('--write-subs'), 'sin subtítulos si no se piden');
check(formatArgs('audio', { audio: 'm4a' }).join(' ').includes('--audio-format m4a --audio-quality 0 --embed-thumbnail'), 'audio M4A con portada');
const opus = formatArgs('audio', { audio: 'opus', subtitulos: true }).join(' ');
check(opus.includes('--audio-format opus') && !opus.includes('--embed-thumbnail') && !opus.includes('--write-subs'), 'Opus sin portada; el audio no lleva subtítulos');
const dl = downloadScript({ url: 'https://a.com/v', quality: '480', formato: { contenedor: 'original', subtitulos: true }, scope: 'primero', dir: '/w/d', cookies: null });
check(dl.includes("'res:480,fps'") && dl.includes("'--embed-subs'"), 'la orden lleva el formato elegido');
check(spawnSync('sh', ['-n', '-c', dl]).status === 0, 'la orden es sh válido');

// Lo guardado.
check(JSON.stringify(formatoDe(null)) === JSON.stringify(FORMATO_INICIAL), 'sin nada guardado: Mejor, MP4, MP3, sin subtítulos');
const f = formatoDe({ calidad: '720', contenedor: 'original', audio: 'opus', subtitulos: true, raro: 1 });
check(f.calidad === '720' && f.contenedor === 'original' && f.audio === 'opus' && f.subtitulos, 'se recupera la última elección');
check(formatoDe({ calidad: '8k', contenedor: 'avi' }).calidad === 'mejor' && formatoDe({ contenedor: 'avi' }).contenedor === 'mp4', 'lo que no se entiende vuelve a lo de siempre');
check(formatoTexto({ ...FORMATO_INICIAL, calidad: '720', subtitulos: true }) === '720p · MP4 · subtítulos', 'resumen del video');
check(formatoTexto({ ...FORMATO_INICIAL, calidad: 'audio', audio: 'm4a' }) === 'Solo audio · M4A (AAC)', 'resumen del audio');

// Rutas.
check(carpetaSegura(' ../Cursos/2026: nuevos ') === 'Cursos 2026 nuevos', 'nombre de carpeta sin barras, puntos al borde ni «:»');
check(carpetaSegura('   ') === 'PyroHorns', 'vacío = PyroHorns');
const cursos = { id: 'g:cursos', nombre: 'Cursos', tipo: 'galeria' as const, carpeta: 'Cursos' };
check(destinoTexto(cursos, false) === 'Películas/PyroHorns/Cursos' && destinoTexto(cursos, true) === 'Música/PyroHorns/Cursos', 'galería: Películas o Música según sea video o audio');
check(destinoTexto(DESTINO_GALERIA, false) === 'Películas/PyroHorns', 'la galería de siempre');
check(nombreDeCarpeta('content://com.android.externalstorage.documents/tree/primary%3ADownload%2FVideos') === 'Videos', 'el nombre de una carpeta elegida');
const lista = destinosDe([{ id: 'g:cursos', nombre: 'Cursos', tipo: 'galeria', carpeta: 'Cursos' }, { id: 'x', nombre: 'Mala', tipo: 'carpeta', uri: 'file:///sdcard' }, { id: 'g:cursos', nombre: 'Repetida', tipo: 'galeria', carpeta: 'X' }]);
check(lista.length === 2 && lista[0]!.id === 'galeria' && lista[1]!.id === 'g:cursos', 'la galería primero, sin repetidas ni rutas que no sean content://');

// La tienda: recordar, agregar y quitar.
const p = useVideosPrefs.getState();
p.agregarDestino({ id: 'c:content://t/tree/primary%3AVideos', nombre: 'Videos', tipo: 'carpeta', uri: 'content://t/tree/primary%3AVideos' });
p.recordar({ ...FORMATO_INICIAL, calidad: '480' }, 'c:content://t/tree/primary%3AVideos');
let s = useVideosPrefs.getState();
check(s.destinos.length === 2 && s.ultimo.calidad === '480' && s.ultimoDestino.startsWith('c:'), 'se recuerda el formato y la ruta de la última vez');
s.quitarDestino('c:content://t/tree/primary%3AVideos');
s = useVideosPrefs.getState();
check(s.destinos.length === 1 && s.ultimoDestino === 'galeria', 'al quitar la ruta usada, vuelve a la galería');
s.quitarDestino('galeria');
check(useVideosPrefs.getState().destinos[0]?.id === 'galeria', 'la galería no se puede quitar');

// La pantalla.
const ui = readFileSync(join(process.cwd(), 'src/app/descargar-videos.tsx'), 'utf8');
check(ui.includes('Guardar en') && ui.includes('＋ Carpeta del teléfono') && ui.includes('＋ Carpeta en la galería') && ui.includes('Rutas de descarga'), 'la pantalla deja elegir dónde y guardar rutas');
check(ui.includes('prefs.recordar(formato, destino.id)') && ui.includes('Listo para bajar:'), 'la pantalla recuerda la última elección y la resume');
done();
