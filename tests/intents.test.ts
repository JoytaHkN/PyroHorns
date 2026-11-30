import { parseRoute, rewriteCommand, stripHonorifics } from '@/lib/assistant/intents';
import { spokenTime } from '@/lib/assistant/slots';
import { check, done } from './helpers';

const now = new Date(2026, 10, 25, 9, 0); // miércoles 25 de noviembre de 2026, 09:00
const act = (input: string) => {
  const r = parseRoute(input, now);
  return r?.kind === 'action' ? r.action : null;
};

check(rewriteCommand('@llamar Ana').text === 'llama a Ana', '@llamar se traduce a «llama a»');
check(rewriteCommand('@buscar la capital de Chile').web === true, '@buscar activa la búsqueda en internet');
check(rewriteCommand('hola').text === 'hola', 'sin comando el texto no cambia');

const call = act('Llamar ahora ya al sgto Ramírez Salinas por el celular');
check(call?.type === 'call' && call.name === 'Ramírez Salinas' && call.channel === 'phone', 'llamar: quita tratamiento, ahora y ya');
const wa = act('llama por whatsapp a mi mamá');
check(wa?.type === 'call' && wa.name === 'mamá' && wa.channel === 'whatsapp', 'WhatsApp: «mi» se quita y el canal se detecta');
check(act('marca a Pedro')?.type === 'call', '«marca a» es llamar');
check(parseRoute('llama', now)?.kind === 'question', 'llamar sin nombre pregunta a quién');

const mail = act('busca el correo de Ana López');
check(mail?.type === 'email' && mail.name === 'Ana López', 'correo de alguien');
check(act('dame el email de Pedro')?.type === 'email', 'email de alguien');

const ev = act('agenda dentista mañana a las 17:00');
check(ev?.type === 'event' && ev.title === 'dentista' && ev.start === new Date(2026, 10, 26, 17, 0).getTime(), 'agenda con día y hora');
const ev2 = act('agenda reunión con Ana el viernes a las 10');
check(ev2?.type === 'event' && ev2.guest === 'Ana' && ev2.start === new Date(2026, 10, 27, 10, 0).getTime(), 'agenda: próximo viernes y con quién');
const ev3 = act('agendar cita pasado mañana a las 9 de la noche');
check(ev3?.type === 'event' && ev3.start === new Date(2026, 10, 27, 21, 0).getTime(), 'pasado mañana y de la noche');
check(parseRoute('agenda dentista', now)?.kind === 'question', 'agenda sin hora pregunta la hora');
// P32-4: lo que dicta el micrófono trae comas y puntos que no son parte del título.
for (const [phrase, title] of [
  ['Agenda Dentista, mañana a la 10.', 'Dentista'],
  ['Agenda de Antista, mañana a la 10.', 'Antista'],
  ['agenda reunión para el viernes a las 10', 'reunión'],
  ['agenda cita de trabajo mañana a las 9', 'cita de trabajo'],
] as const) {
  const e = act(phrase);
  check(e?.type === 'event' && e.title === title, `título limpio: ${phrase} → ${title}`);
}
// P37-2: formas naturales de pedir una llamada.
for (const [phrase, name] of [
  ['Puedes llamar a Pala', 'Pala'],
  ['Quiero llamar a Pala.', 'Pala'],
  ['¿Me podrías llamar a mi mamá?', 'mamá'],
  ['Llama al teléfono de Pala', 'Pala'],
  ['Llamamos al teléfono y se llama Pala y esta es mi contacto, tú tienes acceso.', 'Pala'],
  ['Llama al teléfono que se llama Pala', 'Pala'],
] as const) {
  const e = act(phrase);
  check(e?.type === 'call' && e.name === name, `llamada natural: ${phrase} → ${name}`);
}
check(act('quiero llamar para pedir hora') === null && act('marca la tarea comprar pan como hecha')?.type !== 'call', 'otras frases no se convierten en llamada');
const guest = act('agenda reunión con Ana, mañana a las 10.');
check(guest?.type === 'event' && guest.title === 'reunión' && guest.guest === 'Ana', 'invitado sin puntuación');

const al = act('pon una alarma a las 21:00 que se llame despertar');
check(al?.type === 'alarm' && al.hour === 21 && al.minute === 0 && al.label === 'despertar', 'alarma con hora y nombre');
check(act('pon una alarma a las 9 de la mañana')?.type === 'alarm', 'alarma de la mañana');
const tm = act('temporizador de 2 minutos');
check(tm?.type === 'timer' && tm.seconds === 120, 'temporizador en minutos');
check(act('temporizador de 30 segundos')?.type === 'timer', 'temporizador en segundos');

check(act('anota la tarea comprar pan')?.type === 'task', 'tarea');
check(act('anota que mañana hay lluvia')?.type === 'note', 'nota');
check(act('marca como hecha la tarea comprar pan')?.type === 'complete', 'completar tarea');
check(act('qué tareas tengo')?.type === 'list', 'listar tareas');

check(act('dame una receta de tortilla') === null, 'lo que no es del teléfono va al modelo');
check(act('buenas tardes') === null, 'saludo: va al modelo');

check(stripHonorifics('sargento Ramírez') === 'Ramírez' && stripHonorifics('la señora Ana') === 'Ana', 'quita tratamientos');
// P48: Canary y Parakeet escriben las horas con letras.
{
  const when = new Date(2026, 10, 30, 9, 0);
  const ev = parseRoute('Agenda dentista mañana a las diez.', when);
  check(ev?.kind === 'action' && ev.action.type === 'event' && ev.action.title === 'dentista' && new Date(ev.action.start).getHours() === 10, '«a las diez» crea el evento a las 10');
  const al = parseRoute('Pon una alarma a las siete y media', when);
  check(al?.kind === 'action' && al.action.type === 'alarm' && al.action.hour === 7 && al.action.minute === 30, '«a las siete y media» → 7:30');
  const tarde = parseRoute('agenda reunión el viernes a las cinco de la tarde', when);
  check(tarde?.kind === 'action' && tarde.action.type === 'event' && new Date(tarde.action.start).getHours() === 17, '«a las cinco de la tarde» → 17:00');
  check(spokenTime('a la una y cuarto') === 'a la 1:15' && spokenTime('a las ocho menos cuarto') === 'a las 7:45', 'y cuarto y menos cuarto');
  check(spokenTime('a las 7 y media') === 'a las 7:30' && spokenTime('a las 10') === 'a las 10', 'cifras con «y media»; sin cambios si ya va con cifras');
}
done();
