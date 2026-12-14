// Torrents: magnets, archivos .torrent, buscar en una página, orden de aria2 y avance.
import { fetchScript, grabScript, parsePageMessage, downloadCommand, downloadedFiles, phoneUri, failureReason, findInPage, fromIncoming, isMagnet, isTorrentUrl, magnetName, nextToDownload, parseProgress, type Item } from '@/lib/torrents';
import { check, done } from './helpers';

const hash = 'a'.repeat(40);
check(isMagnet(`magnet:?xt=urn:btih:${hash}&dn=Clase+1`) && isMagnet(`magnet:?dn=x&xt=urn:btih:${'B'.repeat(32).replace(/B/g, 'b')}`) && !isMagnet('magnet:?xt=urn:btih:corto') && !isMagnet('https://x.cl') && !isMagnet(''), 'reconoce magnets con huella de 40 o 32 caracteres');
check(isTorrentUrl('https://u.cl/a/Clase-1.torrent') && isTorrentUrl('https://u.cl/a.torrent?token=1') && !isTorrentUrl('http://u.cl/a.torrent') && !isTorrentUrl('https://u.cl/a.pdf'), 'direcciones a .torrent: solo https');
check(magnetName(`magnet:?xt=urn:btih:${hash}&dn=Redes%20de+datos%201`) === 'Redes de datos 1' && magnetName(`magnet:?xt=urn:btih:${hash}`) === 'Magnet aaaaaaaa', 'nombre del magnet');

const html = `<a href="/curso/clase1.torrent">c1</a> <a href='https://cdn.u.cl/v/clase2.torrent?x=1&amp;y=2'>c2</a> <a href="http://u.cl/inseguro.torrent">no</a>
<a href="magnet:?xt=urn:btih:${hash}&amp;dn=Video+3">m</a> <a href="/curso/semana2">sem 2</a> <a href="/img/logo.png">logo</a> <a href="https://otro.com/x">fuera</a>
texto suelto magnet:?xt=urn:btih:${'c'.repeat(40)}&dn=Suelto <a href="/curso/clase1.torrent">repetido</a>`;
const found = findInPage(html, 'https://u.cl/curso/');
check(found.torrents.map((t) => t.uri).join() === 'https://u.cl/curso/clase1.torrent,https://cdn.u.cl/v/clase2.torrent?x=1&y=2' && found.torrents[0]!.name === 'clase1', 'enlaces .torrent con su dirección completa, sin repetir ni http');
check(found.magnets.length === 2 && found.magnets[0]!.name === 'Video 3' && found.magnets[1]!.name === 'Suelto', 'magnets de enlaces y de texto suelto');
check(found.pages.join() === 'https://u.cl/curso/semana2' && !found.pages.some((p) => p.includes('logo') || p.includes('otro.com')), 'subpáginas del mismo sitio para seguir buscando; sin imágenes ni otros sitios');

const cmd = downloadCommand({ uri: `magnet:?xt=urn:btih:${hash}&dn=It's`, name: 'x' });
check(cmd.includes("command -v aria2c") && cmd.includes('--seed-time=0') && cmd.includes("-d '/sdcard/Download'") && cmd.includes("'\\''") && !cmd.includes("dn=It's'"), 'la orden instala aria2, no se queda subiendo y protege las comillas');
const p = parseProgress('[#2089b0 400KiB/100MiB(0%) CN:1 SD:2 DL:20KiB ETA:1h2m]');
check(p?.percent === 0 && p.done === '400KiB' && p.total === '100MiB' && p.speed === '20KiB' && p.eta === '1h2m' && p.peers === 1, 'avance de aria2');
check(parseProgress('[#a 1.5GiB/2GiB(75%) CN:12 SD:5 DL:3.2MiB]')?.percent === 75 && parseProgress('[#a 1GiB/2GiB(50%)]')?.eta === '—' && parseProgress('hola') === null, 'avance sin ETA y líneas ajenas');
check(failureReason('Could not fetch').includes('conexión') && failureReason('ENOSPC').includes('espacio') && failureReason('No peer').includes('semillas') && failureReason('x\nERROR algo raro\n').includes('ERROR algo'), 'motivo del fallo');
const mk = (id: string, state: Item['state']): Item => ({ id, uri: id, name: id, state, percent: 0, info: '', at: 0 });
check(nextToDownload([mk('a', 'listo'), mk('b', 'espera'), mk('c', 'espera')])?.id === 'b' && nextToDownload([mk('a', 'bajando'), mk('b', 'espera')]) === undefined && nextToDownload([]) === undefined, 'uno a la vez, en orden');
check(fromIncoming(`magnet:?xt=urn:btih:${hash}&dn=Algo`)?.name === 'Algo' && fromIncoming('https://u.cl/x/Clase.torrent')?.name === 'Clase' && fromIncoming('hola') === null, 'lo que llega de otra app');
check(downloadCommand({ uri: 'x', name: 'x' }).includes('@@ARCHIVOS') && downloadCommand({ uri: 'x', name: 'x' }).includes('exit $code'), 'la orden lista lo bajado y conserva el código de salida');
const out = ['[#a 1/2(50%)]', '@@ARCHIVOS', '/sdcard/Download/Curso/clase 1.mp4', '/sdcard/Download/Curso/apuntes.pdf', '/sdcard/Download/Curso/audio.MP3', ''];
check(downloadedFiles(out).join('|') === '/sdcard/Download/Curso/clase 1.mp4|/sdcard/Download/Curso/audio.MP3' && downloadedFiles(['nada']).length === 0, 'solo videos y audios de lo bajado');
check(phoneUri('/sdcard/Download/a b.mp4') === 'file:///storage/emulated/0/Download/a b.mp4', 'ruta del teléfono');
const msg = JSON.stringify({ type: 'grab', pages: [{ url: 'https://campus.cl/curso/1', html: '<a href="/f/a.torrent">a</a><a href="magnet:?xt=urn:btih:' + hash + '&dn=V">m</a>' }, { url: 'https://campus.cl/curso/2', html: '<a href="/f/a.torrent">a</a><a href="/f/b.torrent">b</a>' }, { url: 3, html: 'x' }] });
const pm = parsePageMessage(msg);
check(pm?.type === 'grab' && pm.torrents.length === 2 && pm.magnets.length === 1, 'junta lo de varias páginas sin repetir');
check(parsePageMessage(JSON.stringify({ type: 'files', files: [{ url: 'u', b64: 'QQ==' }, { url: 1 }] }))?.type === 'files' && parsePageMessage('no json') === null && parsePageMessage('{"type":"otro"}') === null, 'mensajes de archivos y basura');
check(grabScript(true).includes('fetch(h,{credentials') && grabScript(false).includes('if(false)') && fetchScript(['https://a/b.torrent']).includes('"https://a/b.torrent"'), 'scripts de la página');
done();
