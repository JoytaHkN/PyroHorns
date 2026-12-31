// P063: guardar un video descargado en una carpeta del teléfono fallaba con «Illegal character in path at index …»: yt-dlp lo nombra
// «Título [id].mp4», expo-file-system pasa la dirección por el analizador de URL (codifica espacios pero deja los corchetes) y Android
// la abre con URI.create, que rechaza `[` y `]`. `fileUri` los codifica antes.
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileUri } from '@/lib/model-files';
import { check, done } from './helpers';

/** Lo que hace expo-file-system con una sola dirección (`Paths.join` → `new URL` → `pathname` → `toString`). */
const comoExpo = (uri: string): string => {
  const u = new URL(uri);
  u.pathname = posix.join(u.pathname);
  return u.toString();
};
/** Caracteres que `java.net.URI` no acepta en la ruta (y un `%` que no sea de un código). */
const ilegalParaJava = (uri: string): boolean => /[ "<>[\\\]^`{|}]|%(?![0-9A-Fa-f]{2})/.test(uri.replace(/^file:\/\//, ''));

const ruta = '/data/user/0/io.github.joytahkn.pyrohorns/files/linux/workspace/.pyrohorns/descargas-video/abc123/Video by Cuenta de ejemplo [AbC123xYz].mp4';
check(ilegalParaJava(comoExpo(`file://${ruta}`)), 'antes: la dirección con «[id]» llegaba a Android con corchetes (el fallo)');
const nueva = comoExpo(fileUri(ruta));
check(!ilegalParaJava(nueva), 'ahora: la dirección no tiene caracteres que Android rechace');
check(decodeURIComponent(new URL(nueva).pathname) === ruta, 'y sigue apuntando al mismo archivo');
for (const nombre of ['100% real ^_^ {x} | y.mp4', 'a\\b "c" <d> `e`.m4a', 'Ñandú álbum #1 ¿qué?.mp3']) {
  const p = `/tmp/descargas/${nombre}`;
  const u = comoExpo(fileUri(p));
  check(!ilegalParaJava(u) && decodeURIComponent(new URL(u).pathname) === p, `nombre raro: ${nombre}`);
}
check(fileUri('/sdcard/Movies/a.mp4') === 'file:///sdcard/Movies/a.mp4', 'una ruta normal no cambia');
check(readFileSync(join(process.cwd(), 'src/lib/videos-motor.ts'), 'utf8').includes('const uri = (path: string) => fileUri(path);'), 'el motor de videos arma las direcciones con fileUri');
for (const f of ['src/app/proyecto-archivos.tsx', 'src/app/nubes.tsx']) {
  const src = readFileSync(join(process.cwd(), f), 'utf8');
  check(src.includes('fileUri(') && !src.includes('`file://${'), `${f}: los nombres que vienen de fuera también van con fileUri`);
}
done();
