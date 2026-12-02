// F28-2: agenda propia. Fechas fijas (martes 1 de diciembre de 2026, 10:00).
import { eventFields, eventRange, formatDay, formatEventTime, groupByDay, parseDay, parseTime, toCalendarEvents, withOwnAgenda } from '@/lib/events';
import { readAgenda, setDevice, type Device } from '@/lib/assistant/run';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import type { AgendaEvent } from '@/types/chat';
import { check, done } from './helpers';

const now = new Date(2026, 11, 1, 10, 0);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const ev = (id: string, title: string, start: number, minutes = 60, extra: Partial<AgendaEvent> = {}): AgendaEvent => ({ id, title, start, end: start + minutes * 60_000, createdAt: 1, ...extra });

check(parseDay('05/12/2026', now) === at(5, 0) && parseDay('5-12-2026', now) === at(5, 0) && parseDay('5/12', now) === at(5, 0), 'día: dd/mm/aaaa, con guiones o sin año');
check(parseDay('31/02/2026', now) === null && parseDay('hola', now) === null && parseDay('', now) === null, 'día inválido: null');
check(parseTime('09:30') === 570 && parseTime('9.5') === 9 * 60 + 5 && parseTime('18') === 1080 && parseTime('24:00') === null && parseTime('10:75') === null, 'hora: hh:mm, h o h.m');
check(eventRange('05/12/2026', '09:30', '45', false, now)?.start === at(5, 9, 30) && eventRange('05/12/2026', '09:30', '45', false, now)?.end === at(5, 10, 15), 'inicio y fin con duración');
check(eventRange('05/12/2026', '', '', true, now)?.allDay === true && eventRange('05/12/2026', '', '', true, now)?.start === at(5, 0), 'todo el día');
check(eventRange('05/12/2026', '', '', false, now) === null && eventRange('', '10:00', '', false, now) === null, 'sin hora (y no todo el día) o sin día: no vale');

const list = [ev('a', 'Dentista', at(2, 15)), ev('b', 'Reunión', at(1, 12)), ev('c', 'Ayer', at(0, 9) /* 30 nov */), ev('d', 'Cumpleaños', at(2, 0), 1440, { allDay: true }), ev('e', 'Lejos', at(20, 8))];
const g = groupByDay(list, now);
check(g.map((s) => s.label).join('|') === 'Hoy|Mañana|domingo 20 de diciembre', 'agrupa por día (hoy, mañana, fecha) y no enseña lo pasado');
check(g[1]!.events.map((x) => x.id).join() === 'd,a', 'dentro del día: todo el día primero, luego por hora');
check(formatDay(at(5, 0), now) === 'sábado 5 de diciembre' && formatDay(at(1, 0), now) === 'Hoy', 'nombre del día');
check(formatEventTime(list[0]!) === '15:00–16:00' && formatEventTime(list[3]!) === 'todo el día', 'hora del evento');
const back = eventFields(list[0]!);
check(back.day === '02/12/2026' && back.time === '15:00' && back.minutes === '60' && eventRange(back.day, back.time, back.minutes, false, now)?.start === list[0]!.start, 'del evento al formulario y vuelta');
const cal = toCalendarEvents([list[3]!, list[0]!]);
check(cal[0]!.allDay === true && cal[1]!.title === 'Dentista' && cal[1]!.end - cal[1]!.start === 3_600_000, 'a eventos del asistente');

// El asistente usa la agenda propia cuando se elige (y el calendario del teléfono, si no).
const calls: string[] = [];
const phoneDevice = {
  addEvent: async () => (calls.push('telefono:crear'), { id: 'x', calendar: 'Teléfono', visible: true }),
  deleteEvent: async () => void calls.push('telefono:borrar'),
  events: async () => (calls.push('telefono:leer'), []),
  openCalendar: async () => void calls.push('telefono:abrir'),
} as unknown as Device;
setDevice(phoneDevice);
useSettings.setState({ agendaApp: 'sistema' });
await readAgenda({ from: at(1, 0), to: at(2, 0), label: 'Hoy' });
check(calls.join() === 'telefono:leer', 'con «sistema» lee el calendario del teléfono');
useSettings.setState({ agendaApp: 'pyrohorns' });
useChat.setState({ events: [] });
const own = withOwnAgenda(phoneDevice);
const saved = await own.addEvent('Prueba propia', at(1, 15), at(1, 16));
check(saved.calendar === 'PyroHorns' && useChat.getState().events.length === 1 && !calls.includes('telefono:crear'), 'con «pyrohorns» crea en la agenda propia, no en el teléfono');
const read = await own.events(at(1, 0), at(2, 0));
check(read.length === 1 && read[0]!.title === 'Prueba propia', 'y lo lee de ahí');
await own.deleteEvent(saved.id);
check(useChat.getState().events.length === 0, 'deshacer lo borra');
done();
