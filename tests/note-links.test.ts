// F28-3: enlaces [[Título]] y retroenlaces entre notas. Datos inventados.
import { backlinks, extractLinks, linksOf, resolveLink } from '@/lib/note-links';
import type { AgendaItem } from '@/types/chat';
import { check, done } from './helpers';

const n = (id: string, text: string, title?: string): AgendaItem => ({ id, kind: 'note', text, ...(title ? { title } : {}), createdAt: 1 });
const viaje = n('v', 'Llevar abrigo y mapa', 'Viaje al sur');
const lista = n('l', 'Lista de compras\npan y leche');
const plan = n('p', 'Plan de diciembre: ver [[Viaje al sur]] y también [[lista de compras]] y [[Algo que no existe]].', 'Plan');
const otra = n('o', 'Recordar [[VIAJE AL SUR|el viaje]] otra vez [[Viaje al sur]]');
const items = [viaje, lista, plan, otra, { id: 't', kind: 'task' as const, text: '[[Viaje al sur]]', createdAt: 2 }];

check(extractLinks('a [[Uno]] b [[Dos|alias]] c [[ uno ]] [[]] [[  ]]').join('|') === 'Uno|Dos', 'extrae los enlaces, con alias, sin repetir ni vacíos');
check(extractLinks('sin enlaces [x] [[sin cerrar').length === 0 && extractLinks('[[a]][[b]]').join() === 'a,b', 'sin enlaces o pegados');
check(resolveLink(items, 'viaje al sur')?.id === 'v' && resolveLink(items, 'Lista de compras')?.id === 'l', 'resuelve por título, sin tildes ni mayúsculas, también el de la primera línea');
check(resolveLink(items, 'Algo que no existe') === null && resolveLink(items, '') === null, 'si no existe, null');
check(resolveLink(items, 'Viaje al sur')?.kind === 'note', 'solo notas, no tareas');
const l = linksOf(items, plan);
check(l.resolved.map((x) => x.id).join() === 'v,l' && l.missing.join() === 'Algo que no existe', 'enlaces de una nota: los que existen y los que faltan');
check(linksOf(items, otra).resolved.length === 1, 'un mismo destino enlazado dos veces cuenta una');
check(backlinks(items, viaje).map((x) => x.id).sort().join() === 'o,p', 'quién enlaza a una nota (sin tareas)');
check(backlinks(items, lista).map((x) => x.id).join() === 'p', 'por el título de la primera línea');
check(backlinks(items, plan).length === 0 && backlinks(items, viaje).every((x) => x.id !== 'v'), 'ni ella misma ni nadie si nadie la enlaza');
check(backlinks([n('a', 'yo [[Yo]]', 'Yo')], n('a', 'yo [[Yo]]', 'Yo')).length === 0, 'una nota que se enlaza a sí misma no cuenta');
done();
