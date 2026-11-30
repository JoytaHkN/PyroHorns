// P52: preguntar por la agenda. Eventos inventados.
import { agendaAnswer, agendaQuery } from '@/lib/assistant/agenda';
import { check, done } from './helpers';

const now = new Date(2026, 10, 30, 14, 0); // lunes 30 de noviembre
const q = (t: string) => agendaQuery(t, now);

check(q('¿Qué tengo mañana?')?.label === 'Mañana, martes 1 de diciembre,', 'qué tengo mañana');
check(q('¿Qué tengo en la agenda hoy?')?.label.startsWith('Hoy') === true, 'agenda de hoy');
check(q('¿Tengo alguna reunión el viernes?')?.label === 'El viernes 4 de diciembre', 'reunión el viernes');
check(q('Qué citas tengo esta semana')?.label === 'Esta semana' && q('qué hay la próxima semana')?.label === 'La próxima semana', 'semanas');
check(q('revisa mi agenda')?.label === 'En los próximos 7 días' && !!q('léeme mi calendario de mañana'), 'sin día: próximos 7');
for (const no of ['agenda dentista mañana a las 10', 'abre el calendario', 'qué tengo que hacer para aprender Linux', 'anota comprar pan', 'qué hora es', 'necesito que organices una reunión el viernes'])
  check(q(no) === null, `no es una consulta: ${no}`);

const range = q('¿Qué tengo mañana?')!;
const at = (h: number, m = 0, day = 1) => new Date(2026, 11, day, h, m).getTime();
const text = agendaAnswer(range, [
  { title: 'Dentista', start: at(10), end: at(11), allDay: false },
  { title: 'Cumpleaños', start: Date.UTC(2026, 11, 1), end: Date.UTC(2026, 11, 2), allDay: true },
  { title: 'Otro día', start: Date.UTC(2026, 11, 2), end: Date.UTC(2026, 11, 3), allDay: true },
]);
check(text.includes('2 eventos') && text.includes('10:00: Dentista') && text.includes('todo el día: Cumpleaños') && !text.includes('Otro día'), 'respuesta del día');
check(agendaAnswer(range, []) === 'Mañana, martes 1 de diciembre, no tienes eventos en el calendario.', 'sin eventos');
// Frases dichas tal cual el 2026-11-30.
check(q('¿Me podrías decir que tengo para mañana?')?.label.startsWith('Mañana') === true, 'con rodeo: qué tengo para mañana');
const past = q('Dime cuáles fueron mis últimos eventos o citas que agendé en el calendario.');
check(!!past && past.latest === true && past.from < now.getTime() && past.to > now.getTime(), 'últimos eventos que agendé');
check(q('cuáles son mis próximos eventos')?.label === 'En los próximos 30 días', 'próximos eventos');
check(q('¿me puedes decir cómo se hace una tortilla mañana?') === null, 'el rodeo solo no basta');
done();
