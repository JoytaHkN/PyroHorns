// P58: frases que fallaron el 2026-12-01 (sin datos reales).
import { countryName } from '@/data/countries';
import { appAnswer, appQuestion } from '@/lib/app-answers';
import { parseRoute } from '@/lib/assistant/intents';
import { timeOf } from '@/lib/assistant/slots';
import { viewRequest } from '@/lib/assistant/views';
import { environmentText } from '@/lib/environment';
import { asksWhereAmI } from '@/lib/place-ask';
import { needsContactCheck } from '@/lib/voice/names';
import { splitSentences } from '@/lib/voice/sentences';
import { check, done } from './helpers';

const now = new Date(2026, 11, 1, 1, 5);
const hour = (t: string) => timeOf(t)?.h;
check(hour('a las tres pm') === 15 && hour('a las 3 p.m.') === 15 && hour('a las doce PM') === 12 && hour('a las 12 am') === 0, '«pm» y «am»');
check(hour('a las 9 de la noche') === 21 && hour('a las 7 de la mañana') === 7 && hour('a las 10') === 10, 'lo de antes sigue igual');
const event = (t: string) => {
  const r = parseRoute(t, now);
  return r?.kind === 'action' && r.action.type === 'event' ? { title: r.action.title, h: new Date(r.action.start).getHours() } : null;
};
const dentist = event('Agéndame una hora al dentista en el calendario para mañana a las tres pm.');
check(dentist?.h === 15 && dentist.title === 'hora al dentista', `título y hora del evento (${JSON.stringify(dentist)})`);
check(event('Me puedes agendar una hora al dentista mañana a las doce PM')?.h === 12, '«me puedes agendar»');
// Casilla 60 (regresión de P58): preguntar si puede llamar no es pedir una llamada.
check(['¿Puedes llamar por teléfono?', 'puedes llamar por teléfono', '¿Puedes llamar?'].every((f) => parseRoute(f, now) === null), '«¿puedes llamar por teléfono?» no es una orden para la planilla (la contesta la app)');
check(parseRoute('¿puedes llamar por WhatsApp a Ana?', now) !== null && parseRoute('llama por teléfono', now)?.kind === 'question', 'las órdenes siguen igual');
const called = (f: string) => { const r = parseRoute(f, now); return r?.kind === 'action' && r.action.type === 'call' ? r.action.name : null; };
check(called('Llama por teléfono a mamá, la tengo guardada como ma.')?.toLowerCase() === 'ma', 'vale el nombre con el que está guardado (visto en el móvil)');
check(called('Llama a mamá, está guardada como Ma') === 'Ma' && called('llama al teléfono de mi mamá que está como Ma') === 'Ma', 'otras formas de decirlo');
check(called('llama a Ana Como') === 'Ana Como', 'un apellido «Como» no se corta');
const alarm = parseRoute('puedes poner una alarma a las 7', now);
check(alarm?.kind === 'action' && alarm.action.type === 'alarm', '«puedes poner una alarma»');
const view = (t: string) => viewRequest(t, now);
check(view('puedes abrir el calendario')?.view === 'calendar' && view('abre mis alarmas')?.view === 'alarms' && view('muéstrame el reloj')?.view === 'alarms', 'abrir calendario y alarmas');
check(['Muéstrame el calendario, ¿dónde quedó agendado?', 'La fecha que recién guardaste', 'yo te concedí acceso y abre el calendario a donde agendaste la'].every((t) => { const v = view(t); return v?.view === 'calendar' && v.last; }), 'abrir donde quedó lo último');
check(!view('Agéndame una hora en el calendario para mañana a las 3') && !view('pon una alarma a las 7') && !view('qué es un calendario'), 'crear o preguntar no abre');
check(['¿A dónde estoy?', 'adónde estoy', '¿En dónde me encuentro ahora?', '¿Dónde estoy?'].every(asksWhereAmI), '«a dónde estoy»');
check(countryName('CL') === 'Chile' && countryName('AR') === 'Argentina' && countryName('ZZ') === 'ZZ', 'nombre del país');
check(appQuestion('¿Qué hora es?') === 'time' && appQuestion('¿qué día es hoy?') === 'time' && !appQuestion('qué hora es en Japón'), 'la hora la contesta la app');
check(appAnswer('time', [], new Date(2026, 11, 1, 14, 5)).startsWith('Son las 14:05'), 'hora');
const s = { device: 'D', build: 'B', voice: 'Canary' };
check(environmentText(new Date(2026, 11, 1, 9, 0), s) === environmentText(new Date(2026, 11, 1, 23, 59), s), 'la instrucción no cambia con la hora (memoria del modelo)');
check(splitSentences('- Uno\n- Dos\n- Tr', false).join('|') === '- Uno|- Dos' && splitSentences('Va 3.', false).length === 0, 'las listas se leen por líneas');
const none = () => false;
check(!needsContactCheck('¿Qué sabes de mí?', none, now) && !needsContactCheck('abre mis alarmas', none, now) && needsContactCheck('Sergente Ramire.', none, now), 'repaso de nombres solo si puede ser un nombre');
done();
