// Frases vistas en el móvil el 2026-11-29 (nombres inventados).
import { searchContactIndex } from '@/lib/assistant/contact-search';
import { pickContact } from '@/lib/assistant/contacts';
import { parseRoute } from '@/lib/assistant/intents';
import { withoutEcho } from '@/lib/echo';
import { speakableText } from '@/lib/voice/sentences';
import { check, done } from './helpers';

const now = new Date(2026, 10, 29, 12, 0);
const called = (text: string) => {
  const r = parseRoute(text, now);
  return r?.kind === 'action' && r.action.type === 'call' ? r.action.name.toLowerCase() : null;
};
check(called('llama al sargento primero') === 'sargento primero', 'el rango con ordinal es el nombre guardado');
check(called('Mi llama al sargento primero.') === 'sargento primero', '«mi llama a»');
check(called('Te digo que llames al sargento primero.') === 'sargento primero', '«te digo que llames a»');
check(called('Entendiste mal, te estoy pidiendo que realices una llamada a uno de mis contactos que se llama Sargento primero, muéstrame cuál es.') === 'sargento primero', 'una llamada pedida con rodeos');
check(called('llama al sargento Ramírez') === 'ramírez', 'con un apellido el rango se sigue quitando');
const event = parseRoute('Agen de una hora al dentista mañana a las 10 de la mañana.', now);
check(event?.kind === 'action' && event.action.type === 'event' && event.action.title.includes('dentista'), '«agen de» es «agenda»');

const index = [{ id: '1', name: 'Sargento 1ro Rojas', starred: false, phone: true }];
check(searchContactIndex('sargento primero', index).length === 1, '«1ro» guardado, «primero» dicho');

check(withoutEcho('**R.I.P.** (Reclamo). Gracias.', 'R.I.P.', true) === '(Reclamo). Gracias.', 'quita la repetición');
check(withoutEcho('**¿Qué hora', '¿Qué hora es?', false) === '', 'a medias se retiene');
check(withoutEcho('**Agen de una hora al dentista mañana a las 10:00 AM.** Vale.', 'Agen de una hora al dentista mañana a las 10 de la mañana.', true) === 'Vale.', 'repetición casi literal');
check(withoutEcho('**Importante:** revisa la batería.', '¿Por qué se apaga?', true).startsWith('**Importante'), 'una negrita normal se respeta');
check(withoutEcho('**hola**', 'hola', true) === '**hola**', 'nunca deja la respuesta vacía');
check(speakableText('**Entendido.** ¿El número?</') === 'Entendido. ¿El número?', 'sin negritas ni etiqueta cortada');
check(called('llama a cabo 1°.') === 'cabo 1°' && called('Llama al cabo 1°') === 'cabo 1°', '«1°» conserva el rango');
const corps = [
  { id: '1', name: 'Cabo 1° Rojas', starred: false, phone: true },
  { id: '2', name: 'Cabo 1ro Soto', starred: false, phone: true },
  { id: '3', name: 'Sargento 1ro Vera', starred: false, phone: true },
];
check(searchContactIndex('cabo primero', corps).map((c) => c.id).sort().join() === '1,2', 'ofrece todos los «cabo 1°» y ningún otro');
check(searchContactIndex('cabo 1°', corps).length === 2, 'también dicho como «1°»');
const pick = pickContact('cabo 1°', corps.slice(0, 2).map((c) => ({ name: c.name, phones: ['1'], emails: [] })));
check(!!pick && 'candidates' in pick && pick.candidates.length === 2, 'con varios, pregunta cuál');
done();
