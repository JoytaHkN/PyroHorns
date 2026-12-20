// P61 (opción c): correo, teléfono y dirección no llegan al modelo; los contesta la app. Datos inventados.
import { buildContext } from '@/lib/context';
import { hasPrivate, hidePrivate, privateAnswer, privateQuestion, sharedProfile } from '@/lib/profile-private';
import type { Message, ProfileEntry } from '@/types/chat';
import { check, done } from './helpers';

const entry = (text: string, field?: string): ProfileEntry => ({ id: text, text, createdAt: 0, ...(field ? { field } : {}) });
const profile = [
  entry('Ana', 'nombre'), entry('ana.prueba@correo.cl', 'correo'), entry('+56 9 1234 5678', 'telefono'),
  entry('Calle Inventada 123', 'direccion'), entry('Villa Falsa', 'ciudad'), entry('foto.jpg', 'foto'),
  entry('Mi otro número es 987 654 321 y escribo a otra@correo.cl'),
];

const shared = sharedProfile(profile).join(' | ');
check(shared.includes('Ana') && shared.includes('Villa Falsa'), 'nombre y ciudad sí van al modelo');
check(!/correo\.cl|1234|Inventada|987|foto/.test(shared), 'ni correo, teléfono, dirección ni foto, tampoco desde las notas');
check(hasPrivate(profile) && !hasPrivate([entry('Ana', 'nombre')]), 'sabe si ha ocultado algo');

const q = (t: string) => privateQuestion(t)?.join(',') ?? null;
check(q('¿Cuál es mi correo?') === 'correo' && q('dime mi número de teléfono') === 'telefono' && q('¿Dónde vivo?') === 'direccion', 'preguntas por tus datos');
check(q('qué correo tengo') === 'correo' && q('oye, cuál es mi dirección') === 'direccion', 'otras formas');
check(q('Hola, ¿cuál es mi correo y mi número telefónico?') === 'correo,telefono' && q('cuál es mi correo y mi número') === 'correo,telefono', 'dos datos a la vez (visto en el móvil)');
check(q('¿qué teléfono tengo?') === null, '«qué teléfono tengo» pregunta por el aparato (casilla 80)');
check(q('revisa mi correo') === null && q('envía un correo a Ana') === null && q('anota mi dirección nueva') === null && q('¿qué es un correo?') === null, 'órdenes y otras preguntas no');
check(q('cuál es mi correo y envíalo a Ana') === null, 'si pide algo más, no es solo la pregunta');

check(privateAnswer(['telefono'], profile).includes('+56 9 1234 5678'), 'la app lo contesta');
const both = privateAnswer(['correo', 'telefono'], profile);
check(both.includes('ana.prueba@correo.cl') && both.includes('1234 5678'), 'contesta los dos');
check(privateAnswer(['correo'], []).includes('Mi perfil'), 'si no está, dice dónde escribirlo');

const leaked = 'Ana: ANA.PRUEBA@correo.cl, +56912345678, calle inventada 123, 987654321.';
check(!/prueba|912345678|inventada|987654/i.test(hidePrivate(leaked, profile)), 'se oculta aunque cambie la forma de escribirlo');
check(hidePrivate('Son las 10:30 del 01/12/2026.', profile) === 'Son las 10:30 del 01/12/2026.', 'lo demás no se toca');

const msg = (role: 'user' | 'assistant', content: string): Message => ({ id: content, role, content, createdAt: 0 });
const history = buildContext(
  [msg('user', 'mi correo es ana.prueba@correo.cl'), msg('assistant', 'Tu correo es ana.prueba@correo.cl.'), msg('user', 'gracias')],
  { contextTokens: 4096, hide: (t) => hidePrivate(t, profile) },
);
check(!history[1]!.content.includes('ana.prueba'), 'una respuesta anterior no devuelve el dato al modelo');
check(history[0]!.content.includes('ana.prueba'), 'lo que escribes tú va tal cual');
done();
