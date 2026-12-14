// Notas al estilo Open Keep: secciones, orden, papelera, lista con casillas, historial y recordatorios.
import { KEEP_COLORS, checklistText, colorOf, daysLeft, expired, inSection, keepOf, labelCounts, move, progress, quickReminders, record, redo, settle, shareText, startHistory, toChecklist, toggle, undo, withKeep } from '@/lib/keep';
import type { AgendaItem } from '@/types/chat';
import { check, done } from './helpers';

const note = (id: string, text: string, extra: Partial<AgendaItem> = {}): AgendaItem => ({ id, kind: 'note', text, createdAt: 1000, updatedAt: 1000, ...extra });
const NOW = new Date(2026, 11, 14, 10, 0).getTime();

check(KEEP_COLORS.length === 11 && colorOf('menta')?.dark === '#264d3b' && colorOf('nada') === undefined, 'paleta de 11 colores');

const a = note('a', 'Comprar pan', { updatedAt: 5000 });
const b = withKeep(note('b', 'Reunión redes', { updatedAt: 4000 }), { pinned: true, labels: ['Estudio', 'estudio', ' '] }, 4000);
const c = withKeep(note('c', 'Viejo', { updatedAt: 3000 }), { archived: true }, 3000);
const d = withKeep(note('d', 'Borrado', { updatedAt: 2000 }), { trashed: NOW - 2 * 86_400_000 }, 2000);
const e = withKeep(note('e', 'Pagar luz', { updatedAt: 1000 }), { remind: NOW + 3600_000, labels: ['Casa'] }, 1000);
const task: AgendaItem = { id: 't', kind: 'task', text: 'tarea', createdAt: 1 };
const all = [a, b, c, d, e, task];

check(keepOf(b).labels?.join() === 'Estudio' && withKeep(a, {}, 1).keep === undefined && withKeep(b, { pinned: false }, 1).keep?.pinned === undefined, 'limpia lo vacío y repite etiquetas');
check(inSection(all, 'notas', '', 'recientes').map((n) => n.id).join() === 'b,a,e', 'notas: fijadas arriba, sin archivadas, papelera ni tareas');
check(inSection(all, 'archivo', '', 'recientes').map((n) => n.id).join() === 'c' && inSection(all, 'papelera', '', 'recientes').map((n) => n.id).join() === 'd', 'archivo y papelera');
check(inSection(all, 'recordatorios', '', 'recientes').map((n) => n.id).join() === 'e', 'recordatorios');
check(inSection(all, 'etiqueta:casa', '', 'recientes').map((n) => n.id).join() === 'e' && inSection(all, 'etiqueta:ESTUDIO', '', 'recientes').length === 1, 'etiquetas sin importar mayúsculas');
check(inSection(all, 'notas', 'reunion REDES', 'recientes').map((n) => n.id).join() === 'b' && inSection(all, 'notas', 'estudio', 'recientes').length === 1, 'búsqueda sin tildes, también en etiquetas');
check(labelCounts(all).map((l) => `${l.label}:${l.count}`).join() === 'Casa:1,Estudio:1', 'etiquetas con su cuenta (sin la papelera)');

// Orden propio
const x = note('x', 'x', { updatedAt: 1 });
const y = note('y', 'y', { updatedAt: 2 });
const z = note('z', 'z', { updatedAt: 3 });
const vis = inSection([x, y, z], 'notas', '', 'manual');
check(vis.map((n) => n.id).join() === 'z,y,x', 'sin orden propio, recientes primero');
const moved = move(vis, 'x', -1);
const applied = [x, y, z].map((n) => moved.find((m) => m.id === n.id) ?? n);
check(inSection(applied, 'notas', '', 'manual').map((n) => n.id).join() === 'z,x,y', 'subir una nota en el orden propio');
check(move(vis, 'z', -1).length === 0 && move(vis, 'x', 1).length === 0, 'no sale por los extremos');
const pinned = withKeep(z, { pinned: true }, 3);
check(move(inSection([x, y, pinned], 'notas', '', 'manual'), 'y', -1).length === 0, 'una suelta no pasa a las fijadas');

// Papelera
check(expired(all, NOW).length === 0 && expired([withKeep(a, { trashed: NOW - 8 * 86_400_000 })], NOW).length === 1, 'la papelera borra a los 7 días');
check(daysLeft(d, NOW) === 5, 'días que quedan');

// Lista con casillas
let n = 0;
const list = toChecklist('- [ ] leche\n- [x] pan\nhuevos\n\n• queso', () => `i${n++}`);
check(list.length === 4 && list[1]!.done && list[2]!.text === 'huevos' && list[3]!.text === 'queso', 'texto a casillas');
check(checklistText(list) === '- [ ] leche\n- [x] pan\n- [ ] huevos\n- [ ] queso', 'casillas a Markdown');
check(settle(toggle(list, 'i0')).map((c) => c.text).join() === 'huevos,queso,leche,pan' && progress(toggle(list, 'i0')).done === 2, 'las hechas pasan al final');
check(shareText(withKeep(note('l', checklistText(list), { title: 'Súper' }), { list }, 1)) === 'Súper\n\n☐ leche\n☑ pan\n☐ huevos\n☐ queso' && shareText(note('m', ' hola ')) === 'hola', 'texto para compartir');

// Deshacer y rehacer
let h = startHistory('');
h = record(h, 'h');
h = record(h, 'ho');
h = record(h, 'hol', true);
check(h.now === 'hol' && h.past.length === 2, 'los cambios seguidos se juntan');
h = undo(h);
check(h.now === 'h' && redo(h).now === 'hol', 'deshacer y rehacer');
check(record(undo(h), 'x').future.length === 0 && undo(startHistory('a')).now === 'a', 'un cambio nuevo borra lo rehacible');

const q = quickReminders(NOW);
check(q.map((r) => r.id).join() === 'hora,noche,manana,semana' && q[2]!.at === new Date(2026, 11, 15, 9).getTime(), 'recordatorios rápidos');
check(quickReminders(new Date(2026, 11, 14, 21).getTime()).every((r) => r.id !== 'noche'), 'si ya pasó la noche, no se ofrece');
done();
