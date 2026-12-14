import { widgetData } from '@/lib/notas-widget';
import { withKeep } from '@/lib/keep';
import type { AgendaItem } from '@/types/chat';
import { check, done } from './helpers';

const n = (id: string, at: number, title = id): AgendaItem => ({ id, kind: 'note', text: '', title, createdAt: 1, updatedAt: at });
const items = [n('a', 1), withKeep(n('b', 2), { pinned: true }, 2), withKeep(n('c', 3), { list: [{ id: 'x', text: 'leche', done: false }] }, 3), withKeep(n('d', 4), { trashed: 9 }, 4), n('e', 5), n('f', 6), { id: 't', kind: 'task' as const, text: 'tarea', createdAt: 1 }];
const rows = (JSON.parse(widgetData(items, false)) as { rows: { id: string; text: string }[] }).rows;
check(rows.map((r) => r.id).join() === 'b,f,e,c' && rows[0]!.text === '📌 b' && rows[3]!.text === '☑ c', 'las fijadas primero, luego las recientes; sin papelera ni tareas; 4 como máximo');
const locked = JSON.parse(widgetData(items, true)) as { locked: boolean; rows: unknown[] };
check(locked.locked && locked.rows.length === 0 && !widgetData(items, true).includes('"b"'), 'con el bloqueo puesto no sale ningún título');
check(JSON.parse(widgetData([], false)).rows.length === 0 && (JSON.parse(widgetData([n('z', 1, 'x'.repeat(200))], false)) as { rows: { text: string }[] }).rows[0]!.text.length <= 60, 'sin notas, y títulos largos recortados');
done();
