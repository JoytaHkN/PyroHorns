import { accountsOf, defaultCalendar, ofAccount, type CalEvent, type DeviceCalendar } from '@/lib/calendar';
import { check, done } from './helpers';

const cal = (id: string, account: string, over: Partial<DeviceCalendar> = {}): DeviceCalendar => ({ id, name: account, account, color: '#000', writable: true, visible: true, primary: false, ...over });
const calendars = [cal('1', 'ana@gmail.com', { primary: true }), cal('2', 'ana@gmail.com'), cal('3', 'equipo@gmail.com'), cal('4', 'equipo@gmail.com', { writable: false }), cal('5', 'PyroHorns')];
const ev = (id: string, calendarId: string): CalEvent => ({ id, title: id, start: 0, end: 1, allDay: false, location: '', notes: '', calendarId, color: '', repeats: false });
const events = [ev('a', '1'), ev('b', '2'), ev('c', '3'), ev('propio:x', ''), ev('d', '5')];
const ids = (list: CalEvent[]) => list.map((e) => e.id).join(',');

check(accountsOf(calendars, true).map((a) => a.label).join('|') === 'ana|equipo|PyroHorns', 'una por cuenta, sin repetir y la propia al final');
check(accountsOf([cal('1', 'x@empresa.cl')], false)[0]!.label === 'x@empresa.cl', 'otros dominios se ven enteros');
check(ids(ofAccount(events, calendars, null)) === 'a,b,c,propio:x,d', 'todas');
check(ids(ofAccount(events, calendars, 'ana@gmail.com')) === 'a,b' && ids(ofAccount(events, calendars, 'equipo@gmail.com')) === 'c', 'una cuenta');
check(ids(ofAccount(events, calendars, 'PyroHorns')) === 'propio:x,d', 'lo propio');
check(defaultCalendar(calendars, 'equipo@gmail.com')?.id === '3' && defaultCalendar(calendars, null)?.id === '1', 'lo nuevo va a la cuenta elegida');
check(defaultCalendar(calendars, 'nadie@gmail.com') === undefined, 'cuenta sin calendario donde escribir');
done();
