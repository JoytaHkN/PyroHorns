import { byDay, dayKey, fromUtcDay, localRange, monthGrid, parseOrder, toUtcDay, type CalEvent } from '@/lib/calendar';
import { parseIncoming } from '@/lib/incoming-parse';
import { check, done } from './helpers';

const grid = monthGrid(2026, 11);
check(grid.length === 42 && grid[0]!.getDay() === 1 && dayKey(grid[0]!) === '2026-11-30' && dayKey(grid[1]!) === '2026-12-01', 'diciembre de 2026 empieza en la semana del lunes 30');
check(monthGrid(2027, 1)[0]!.getDate() === 1, 'febrero de 2027 empieza en lunes');
const midnight = new Date(2026, 11, 10).getTime();
check(fromUtcDay(Date.UTC(2026, 11, 10)) === midnight && toUtcDay(midnight) === Date.UTC(2026, 11, 10), 'todo el día: mismo día en las dos horas');
const ev = (id: string, start: number, end: number, allDay = false): CalEvent => ({ id, title: id, start, end, allDay, location: '', notes: '', calendarId: '1', color: '#ff0000', repeats: false });
const H = 3_600_000;
const days = byDay([ev('clase', midnight + 9 * H, midnight + 10 * H), ev('feriado', Date.UTC(2026, 11, 8), Date.UTC(2026, 11, 9), true), ev('viaje', midnight + 20 * H, midnight + 30 * H), ev('punto', midnight, midnight)], grid);
check(days.get('2026-12-10')!.map((e) => e.id).join() === 'punto,clase,viaje', 'en orden, y un evento sin duración también se ve');
check(days.get('2026-12-11')!.map((e) => e.id).join() === 'viaje' && days.get('2026-12-08')!.map((e) => e.id).join() === 'feriado' && !days.has('2026-12-09'), 'varios días y fin exclusivo');
check(localRange(ev('x', Date.UTC(2026, 11, 8), Date.UTC(2026, 11, 9), true)).start === new Date(2026, 11, 8).getTime(), 'rango local');
check(parseOrder('{"open":"new","title":"a"}')?.title === 'a' && parseOrder('{"open":"x"}') === null && parseOrder('mal') === null && parseOrder(undefined) === null, 'órdenes de fuera');
check(parseIncoming('{"kind":"calendar","text":"{}"}')?.kind === 'calendar' && parseIncoming('{"kind":"media","text":"file:///x"}')?.kind === 'media' && parseIncoming('{"kind":"media","text":"content://x"}') === null, 'llega calendario y audio');
done();
