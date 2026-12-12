// Transmitir como PlayBridge: enlaces, listas M3U, calidades HLS, cola, progreso y detección en páginas.
import { addDetected, extensionOf, fraction, hlsVariants, isHlsMaster, isStreamUrl, mimeOfUrl, nameOfUrl, nextIndex, parseM3u, previousIndex, resumeFrom } from '@/lib/stream';
import { check, done } from './helpers';

check(extensionOf('https://x.cl/a/b/Video.MP4?token=1#t') === 'mp4' && extensionOf('https://x.cl/watch') === '' && mimeOfUrl('https://x.cl/s/index.m3u8') === 'application/x-mpegURL' && mimeOfUrl('https://x.cl/a.mpd') === 'application/dash+xml' && mimeOfUrl('https://x.cl/pagina') === null, 'tipo de un enlace por su terminación');
check(isStreamUrl('https://a.cl/v.mp4') && !isStreamUrl('http://a.cl/v.mp4') && !isStreamUrl('hola') && !isStreamUrl('https://a b'), 'solo se aceptan enlaces https');
check(nameOfUrl('https://cdn.x.cl/videos/Mi_clase-01.mp4?x=1') === 'Mi clase 01' && nameOfUrl('https://x.cl/') === 'x.cl', 'nombre a partir del enlace');

const m3u = '﻿#EXTM3U\n#EXTINF:-1 tvg-logo="https://l/a.png" group-title="Noticias",Canal Uno\nhttps://tv.cl/uno.m3u8\n#EXTINF:-1 group-title="Cine",Canal, Dos\nhttps://tv.cl/dos.m3u8\n#EXTVLCOPT:x\nrtmp://no/sirve\nhttps://tv.cl/sin-info.mp4\n';
const list = parseM3u(m3u);
check(list.length === 3 && list[0]!.title === 'Canal Uno' && list[0]!.group === 'Noticias' && list[0]!.logo === 'https://l/a.png' && list[1]!.title === 'Dos' && list[2]!.title === 'sin-info.mp4', 'lista M3U: títulos, grupos y logos; sin enlaces que no sean http');
check(parseM3u('nada').length === 0 && parseM3u('').length === 0, 'M3U vacía o ajena');

const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\nlow/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720\n/hd/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=300000\nhttps://otro.cl/audio.m3u8\n';
check(isHlsMaster(master) && !isHlsMaster('#EXTM3U\n#EXTINF:10,\nseg1.ts'), 'reconoce la lista maestra de un HLS');
const variants = hlsVariants(master, 'https://cdn.cl/vid/master.m3u8');
check(variants.map((v) => v.label).join() === '720p,360p,300 kbps' && variants[0]!.url === 'https://cdn.cl/hd/index.m3u8' && variants[1]!.url === 'https://cdn.cl/vid/low/index.m3u8' && variants[2]!.url === 'https://otro.cl/audio.m3u8', 'calidades: de mejor a peor y con la dirección completa');

check(nextIndex(3, 0, 'no') === 1 && nextIndex(3, 2, 'no') === null && nextIndex(3, 2, 'lista') === 0 && nextIndex(3, 1, 'una') === 1 && nextIndex(0, 0, 'lista') === null, 'cola: siguiente, repetir lista y repetir una');
check(nextIndex(4, 1, 'no', true, () => 0.1) !== 1 && nextIndex(4, 1, 'no', true, () => 0.1) !== null, 'al azar nunca repite la actual');
check(previousIndex(3, 2) === 1 && previousIndex(3, 0) === 0 && previousIndex(0, 0) === null, 'cola: anterior');
check(resumeFrom({ position: 600, duration: 3000 }) === 600 && resumeFrom({ position: 10, duration: 3000 }) === 0 && resumeFrom({ position: 2900, duration: 3000 }) === 0 && resumeFrom(undefined) === 0 && resumeFrom({ position: 100, duration: 0 }) === 0, 'seguir donde quedaste (no al principio ni al final)');
check(fraction({ position: 30, duration: 120 }) === 0.25 && fraction(undefined) === 0 && fraction({ position: 500, duration: 100 }) === 1, 'cuánto va');

let found = addDetected([], JSON.stringify({ url: 'https://a.cl/s/index.m3u8', kind: 'red', title: 'Mi página' }));
found = addDetected(found, JSON.stringify({ url: 'https://a.cl/s/index.m3u8', kind: 'red' }));
found = addDetected(found, JSON.stringify({ url: 'https://a.cl/clip', kind: 'video', title: 'x' }));
found = addDetected(found, JSON.stringify({ url: 'https://a.cl/seg1.ts', kind: 'red' }));
found = addDetected(found, JSON.stringify({ url: 'http://a.cl/inseguro.mp4', kind: 'video' }));
found = addDetected(found, JSON.stringify({ url: 'https://a.cl/pagina', kind: 'red' }));
found = addDetected(found, 'no es json');
check(found.map((d) => d.url).join() === 'https://a.cl/s/index.m3u8,https://a.cl/clip', 'detección: sin repetidos, sin fragmentos .ts, sin http y sin páginas');
done();
