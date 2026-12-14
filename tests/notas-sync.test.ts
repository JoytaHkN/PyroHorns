// Sincronizar notas con una nube: cruce por fecha, borrados y lectura del archivo.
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
done();
