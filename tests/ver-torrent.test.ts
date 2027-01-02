import { execFileSync } from 'node:child_process';
import { CARPETA_VER, REGLAS, aBytes, decidirCambio, idVerValido, leerWebtorrent, urlParaRed, verTorrentScript, type Muestra } from '../src/lib/ver-torrent';
import { check, done } from './helpers';

const tira = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
const hex = 'c12fe1c06bba254a9dc9f519b335aa7c1367a88a';
check(idVerValido(hex) && idVerValido(`magnet:?xt=urn:btih:${hex}`) && idVerValido('https://webtorrent.io/torrents/sintel.torrent') && !idVerValido('hola; rm -rf /') && !idVerValido('http://x.com/a.torrent'), 'solo ids de torrent válidos');
check(tira(() => verTorrentScript('magnet:?xt=urn:btih:zz; reboot')) && tira(() => verTorrentScript(hex, 80)), 'el guion rechaza lo raro');
const s = verTorrentScript(`magnet:?xt=urn:btih:${hex}&dn=Ej'emplo`);
execFileSync('bash', ['-n'], { input: s });
check(s.includes('webtorrent-cli@6.0.1') && s.includes(CARPETA_VER) && s.includes('--port 8976') && !s.includes("dn=Ej'emplo'"), 'guion: versión fija, carpeta, puerto y comillas a salvo');
check(verTorrentScript(`urn:btih:${hex}`).includes(`download '${hex}'`), 'el código se pasa sin «btih:»');

check(aBytes('9.4 MB') === 9_400_000 && aBytes('165 B') === 165 && aBytes('62 kB') === 62_000 && aBytes('basura') === 0, 'aBytes');
const e1 = leerWebtorrent('\u001b[1mSpeed:\u001b[22m 9.4 MB/s Downloaded: 123 MB/129 MB Uploaded: 292 KB');
check(e1.velocidad === 9_400_000 && e1.bajado === 123_000_000 && e1.total === 129_000_000, 'lee velocidad y avance (aunque traiga colores)');
const e2 = leerWebtorrent('Running time: 37 seconds  Time remaining: a few seconds  Peers: 27/29');
check(e2.segundos === 37 && e2.conectados === 27 && e2.peers === 29, 'lee los pares');
check(leerWebtorrent('Server running at: http://localhost:8988/webtorrent/08ada5/Sintel/Sintel.mp4').servidor === 'http://localhost:8988/webtorrent/08ada5/Sintel/Sintel.mp4' && leerWebtorrent('IP:192.168.4.28').ip === '192.168.4.28' && leerWebtorrent('INSTALANDO').instalando === true && !!leerWebtorrent('SIN_NODE').error, 'servidor, IP e instalación');
check(urlParaRed('http://localhost:8988/webtorrent/x/Mi video.mp4', '192.168.1.9') === 'http://192.168.1.9:8988/webtorrent/x/Mi%20video.mp4' && urlParaRed('http://otro.com/x', '1.2.3.4') === null, 'urlParaRed cambia localhost y codifica');

// Cambio automático
const m = (t: number, bajado: number, conectados = 5): Muestra => ({ t, bajado, conectados });
const sano = Array.from({ length: 13 }, (_, i) => m(i * 5000, i * 5_000_000));
check(!decidirCambio({ ahora: 60_000, inicio: 0, servidorDesde: 2000, muestras: sano, terminado: false }).cambiar, 'bajando bien: no cambia');
check(decidirCambio({ ahora: 80_000, inicio: 0, servidorDesde: null, muestras: [], terminado: false }).motivo?.includes('quién comparta') === true && !decidirCambio({ ahora: 30_000, inicio: 0, servidorDesde: null, muestras: [], terminado: false }).cambiar, 'sin servidor: espera y luego cambia');
const pegado = Array.from({ length: 13 }, (_, i) => m(i * 5000, 10_000_000 + i * 1000));
check(decidirCambio({ ahora: 60_000, inicio: 0, servidorDesde: 2000, muestras: pegado, terminado: false }).motivo === 'se quedó sin avanzar', 'sin avance: cambia');
const sinPares = Array.from({ length: 10 }, (_, i) => m(i * 5000, 1_000_000 + i * 5_000_000, 0));
check(decidirCambio({ ahora: 45_000, inicio: 0, servidorDesde: 2000, muestras: sinPares, terminado: false }).motivo === 'no hay nadie compartiéndolo ahora', 'sin pares: cambia');
const lento = Array.from({ length: 13 }, (_, i) => m(i * 5000, i * 500_000));
check(decidirCambio({ ahora: 60_000, inicio: 0, servidorDesde: 2000, muestras: lento, terminado: false }).motivo?.includes('lento') === true, 'muy lento: cambia');
check(!decidirCambio({ ahora: 60_000, inicio: 0, servidorDesde: 2000, muestras: pegado, terminado: true }).cambiar && !decidirCambio({ ahora: 5000, inicio: 0, servidorDesde: 1000, muestras: [m(0, 0), m(4000, 0)], terminado: false }).cambiar, 'terminado o muy pronto: no cambia');
check(REGLAS.velMin > 0, 'reglas');
done();
