// Materia desde Drive: enlaces, comparación con lo visto, órdenes de rclone y asignatura de cada archivo.
import { isFree, fetchScript, fileList, folderIdFrom, keyOf, libraryFor, madeKey, manifestScript, parseManifest, plan, signature, sourceOf } from '@/lib/materia-nube';
import { check, done } from './helpers';

const ID = '1Ry3qJM2Rt8MzIVNiSTLhcH2CxOdeLqU-';
check(folderIdFrom(`https://drive.google.com/drive/folders/${ID}`) === ID, 'enlace de carpeta');
check(folderIdFrom(`https://drive.google.com/drive/folders/${ID}?usp=sharing`) === ID && folderIdFrom(`https://drive.google.com/drive/u/1/folders/${ID}`) === ID, 'con parámetros y cuenta');
check(folderIdFrom(`https://drive.google.com/open?id=${ID}`) === ID && folderIdFrom(ID) === ID, 'formato antiguo e identificador solo');
check(folderIdFrom('https://example.com/folders/' + ID) === null && folderIdFrom('hola') === null && folderIdFrom('http://drive.google.com/drive/folders/' + ID) === null, 'lo que no es de Drive');

const json = JSON.stringify([
  { Path: 'Redes/Clase 1.pdf', ID: 'a', ModTime: '2026-01-01T00:00:00Z', Size: 100, IsDir: false },
  { Path: 'Redes', ID: 'd', ModTime: '', Size: -1, IsDir: true },
  { Path: 'Redes/Guía.docx', ID: 'b', ModTime: '2026-01-02T00:00:00Z', Size: -1, IsDir: false },
  { Path: 'Redes/video.avi', ID: 'c', ModTime: '2026-01-03T00:00:00Z', Size: 900e6, IsDir: false },
  { Path: 'Redes/foto.xyz', ID: 'e', ModTime: '2026-01-03T00:00:00Z', Size: 5, IsDir: false },
]);
const now = parseManifest(json);
check(now.length === 4 && now[0]!.path === 'Redes/Clase 1.pdf' && now[1]!.size === -1, 'lista sin carpetas');

const first = plan(now, {});
check(first.fetch.map((r) => r.path).join() === 'Redes/Clase 1.pdf,Redes/Guía.docx' && first.skipped.length === 2 && first.same === 0, 'primera vez: lo legible; lo enorme o ilegible se salta');
const seen = Object.fromEntries(now.map((r) => [r.path, signature(r)]));
check(plan(now, seen).fetch.length === 0 && plan(now, seen).same === 4, 'sin cambios no se baja nada');
const changed = now.map((r) => (r.path === 'Redes/Clase 1.pdf' ? { ...r, mod: '2026-02-01T00:00:00Z' } : r));
check(plan(changed, seen).fetch.map((r) => r.path).join() === 'Redes/Clase 1.pdf', 'un archivo modificado se vuelve a traer');
const gone = plan(now.slice(1), seen);
check(gone.fetch.length === 0, 'lo que se borró del Drive no hace nada (no se borra aquí)');

const s = manifestScript(ID, 'k');
check(s.includes('lsjson -R --files-only') && s.includes(`--drive-root-folder-id '${ID}'`) && s.includes('--drive-export-formats docx,xlsx,pptx') && !/\b(delete|purge|sync|move|mkdir drive|copyto drive)\b/.test(s), 'listar: solo lectura');
const f = fetchScript(ID, 'k');
check(f.includes('rclone copy') && f.includes('--files-from /workspace/.nubes/materia-k-lista.txt') && f.includes("'/workspace/nubes/materia/k'") && !/\b(sync|delete|purge|move)\b/.test(f), 'traer: copy hacia la copia local, sin borrar');
check(fileList(first.fetch) === 'Redes/Clase 1.pdf\nRedes/Guía.docx', 'lista de archivos');

const known = ['Redes 1', 'Sistemas Operativos', 'Seguridad en Redes'];
check(libraryFor('x.pdf', 'una', 'Mi ramo', known) === 'Mi ramo' && libraryFor('Redes 1/x.pdf', 'una', 'Mi ramo', known) === 'Mi ramo', 'modo una asignatura');
check(libraryFor('Redes 1/x.pdf', 'subcarpetas', 'Mi ramo', known) === 'Redes 1' && libraryFor('sistemas operativos - 2025/a/b.pdf', 'subcarpetas', 'Mi ramo', known) === 'Sistemas Operativos', 'subcarpeta igual o parecida a una asignatura');
check(libraryFor('Taller de Tesis/a.pdf', 'subcarpetas', 'Mi ramo', known) === 'Taller de Tesis' && libraryFor('suelto.pdf', 'subcarpetas', 'Mi ramo', known) === 'Mi ramo', 'carpeta nueva con su nombre; archivo suelto al de respaldo');
check(keyOf(ID) === '1ry3qjm2rt8m' && sourceOf('k', 'a/b.pdf') === 'drive:k:a/b.pdf' && madeKey('L', 'p', 's', 'resumen') === 'L|p|s|resumen', 'claves');
const c = (apiModel: string) => ({ cloud: { apiModel } });
check(isFree({}, false) && isFree(c('x'), true) && isFree(c('llama-3:free'), false) && isFree(c('qwen4-max-free'), false), 'gratuitos: locales, sin llave y los «free»');
check(!isFree(c('gpt-5'), false) && !isFree(c('freedom-model'), false), 'los demás no se marcan');
done();
