// Sincronizar notas con una nube: cruce por fecha, borrados y lectura del archivo.
import { CLOUDS, statusScript, webdavScript, webdavUrlOk } from '@/lib/nubes';
import { downloadScript, mergeNotes, parseRemote, serialize, syncError, uploadScript } from '@/lib/notas-sync';
import type { AgendaItem } from '@/types/chat';
import { check, done } from './helpers';

const n = (id: string, at: number, text = id): AgendaItem => ({ id, kind: 'note', text, createdAt: 1, updatedAt: at });
const ids = (l: AgendaItem[]) => l.map((x) => x.id).sort().join();

// Primera vez: todo se junta
let m = mergeNotes([n('a', 10), n('b', 10)], [n('c', 10)], {});
check(ids(m.all) === 'a,b,c' && ids(m.save) === 'c' && m.remove.length === 0, 'primera vez: se juntan las dos');
check(m.base.a === 10 && m.base.c === 10, 'se recuerda lo que había');

// La más nueva gana
m = mergeNotes([n('a', 10, 'vieja')], [n('a', 20, 'nueva')], { a: 10 });
check(m.all[0]!.text === 'nueva' && ids(m.save) === 'a', 'gana la de la nube si es más nueva');
m = mergeNotes([n('a', 30, 'mía')], [n('a', 20, 'nube')], { a: 10 });
check(m.all[0]!.text === 'mía' && m.save.length === 0, 'gana la del teléfono si es más nueva');
m = mergeNotes([n('a', 20)], [n('a', 20, 'otra')], { a: 20 });
check(m.all[0]!.text === 'a', 'si empatan, queda la del teléfono');

// Borrados
m = mergeNotes([n('a', 10)], [], { a: 10 });
check(m.remove.join() === 'a' && m.all.length === 0, 'borrada en la nube y sin tocar aquí: se borra aquí');
m = mergeNotes([n('a', 15)], [], { a: 10 });
check(m.remove.length === 0 && ids(m.all) === 'a', 'borrada en la nube pero editada aquí: se conserva');
m = mergeNotes([], [n('a', 10)], { a: 10 });
check(m.all.length === 0 && m.save.length === 0, 'borrada aquí: no resucita desde la nube');
m = mergeNotes([], [n('a', 25)], { a: 10 });
check(ids(m.save) === 'a', 'borrada aquí pero editada en la nube: vuelve');
check(mergeNotes([{ id: 't', kind: 'task', text: 'x', createdAt: 1 }], [], {}).all.length === 0, 'las tareas no se sincronizan');

// Archivo
const file = serialize([n('a', 5)]);
check(parseRemote(file)?.[0]?.id === 'a' && parseRemote('no') === null && parseRemote('{"v":2,"notes":[]}') === null && parseRemote('{"v":1,"notes":[1,{"id":"x"}]}')?.length === 0, 'lee el archivo y descarta lo raro');

// Órdenes
const down = downloadScript('onedrive');
check(down.includes("rclone lsf 'onedrive:PyroHorns'") && down.includes('copyto') && !/\b(sync|delete|purge|move)\b/.test(down), 'bajar: solo copia hacia el teléfono');
const up = uploadScript('dropbox');
check(up.includes("copyto /workspace/.nubes/notas-subir.json 'dropbox:PyroHorns/notas.json'") && !/\b(sync|delete|purge)\b/.test(up), 'subir: un solo archivo, sin sync ni borrar');
check(syncError('Failed: 403 insufficientPermissions').includes('solo lectura') && syncError("didn't find section in config file").includes('Nubes') && syncError('x\ny') === 'x y', 'errores en palabras');
// WebDAV
check(CLOUDS.some((c) => c.id === 'webdav') && statusScript().includes("grep -qE '^(token|url)'"), 'WebDAV está entre las nubes y se detecta como conectada');
check(webdavUrlOk('https://nube.midominio.cl/remote.php/dav/files/ana/') && webdavUrlOk('http://192.168.1.50:5005') && webdavUrlOk('http://nas.local/dav') && webdavUrlOk('http://mi-nas:5005') && webdavUrlOk('http://172.20.0.4'), 'https siempre; http solo en tu red');
check(!webdavUrlOk('http://example.com/dav') && !webdavUrlOk('http://8.8.8.8') && !webdavUrlOk('ftp://nas') && !webdavUrlOk('nas') && !webdavUrlOk('') && !webdavUrlOk('http://172.32.0.1'), 'http hacia internet o direcciones raras: no');
const dav = webdavScript('https://n.cl/remote.php/dav/files/ana', "ana", "p'a ss");
check(dav.includes('--obscure') && dav.includes("pass 'p'\\''a ss'") && dav.includes('vendor other') && dav.includes('rclone config delete webdav; echo NO_ENTRA') && !/\b(sync|purge|rmdirs)\b/.test(dav), 'conectar: clave cifrada por rclone y comillas a salvo; si no entra, se borra');
check(webdavScript('https://cloud.nextcloud.com/dav', 'a', 'b').includes('vendor nextcloud'), 'reconoce Nextcloud');
done();
