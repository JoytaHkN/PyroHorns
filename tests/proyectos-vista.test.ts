// P097: la pestaña Proyectos con proyectos del chat y del Taller, cada uno en su sección.
import { elMasReciente, proyectosDeChat, proyectosDeTaller } from '@/lib/proyectos-vista';
import { check, done } from './helpers';

const conv = (projectId: string, title: string, updatedAt: number, n = 1) => ({ projectId, title, updatedAt, messages: new Array(n).fill(0) });
const chat = proyectosDeChat([{ id: 'a', name: 'Tesis' }, { id: 'b', name: 'Viaje' }, { id: 'c', name: 'Vacío' }], [conv('a', 'Métodos', 100), conv('a', 'Intro', 50), conv('b', 'Hostales', 300), conv('b', 'Sin mensajes', 999, 0)]);
check(chat.map((p) => p.nombre).join() === 'Viaje,Tesis,Vacío', 'los del chat, por lo último hablado; los vacíos al final');
check(chat[0]!.conversaciones === 1 && chat[0]!.ultimaTitulo === 'Hostales', 'solo cuentan las conversaciones con mensajes');
check(chat[1]!.conversaciones === 2 && chat[1]!.ultimaTitulo === 'Métodos', 'la última es la más reciente');

const taller = proyectosDeTaller([{ name: 'web', path: '/w/web' }, { name: 'app', path: '/w/app' }], ['/w/app'], [{ path: '/w/app', title: 'Rediseño', updatedAt: 200 }, { path: '/w/app', title: 'Archivada', updatedAt: 900, archived: true }]);
check(taller.map((p) => p.nombre).join() === 'app,web', 'los del Taller, por el orden en que se abrieron');
check(taller[0]!.ultimaTitulo === 'Rediseño' && taller[0]!.tipo === 'taller', 'una conversación archivada no cuenta como la última');

check(elMasReciente(chat, taller)?.nombre === 'Viaje', 'el más reciente de los dos tipos');
check(elMasReciente(chat, [{ ...taller[0]!, ultimaAt: 500 }])?.tipo === 'taller', 'puede ser uno del Taller');
check(elMasReciente(proyectosDeChat([{ id: 'x', name: 'X' }], []), []) === null, 'sin ninguna conversación no hay «Seguir en»');
// P118: dos carpetas con el mismo nombre se distinguen por dónde están.
{
  const v = proyectosDeTaller([{ name: 'Ejemplo', path: '/workspace/repos/Ejemplo' }, { name: 'Ejemplo', path: '/sdcard/IA/Ejemplo' }, { name: 'Otro', path: '/workspace/repos/Otro' }], [], []);
  check(v[0]!.lugar === 'En Linux (Debian)' && v[1]!.lugar === 'En el teléfono', 'mismo nombre: se dice dónde está cada uno');
  check(v[2]!.lugar === null && v[2]!.ruta === '/workspace/repos/Otro', 'nombre único: sin etiqueta, con su ruta');
}
done();
