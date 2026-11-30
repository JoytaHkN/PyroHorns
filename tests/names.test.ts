// P48: Canary, Parakeet y Moonshine repasan los nombres de la agenda con whisper. Nombres inventados.
import { searchContactIndex, type ContactEntry } from '@/lib/assistant/contact-search';
import { goesToWeb, needsContactCheck, pickByContacts } from '@/lib/voice/names';
import { check, done } from './helpers';

const index: ContactEntry[] = [{ id: '1', name: 'Yaritza Quilodrán', starred: true, phone: true }];
const has = (name: string) => searchContactIndex(name, index, 1).length > 0;

check(!needsContactCheck('llama a Yaritza', has), 'un nombre que está no se repasa');
check(needsContactCheck('llama a Jaricha', has) && pickByContacts('llama a Jaricha', 'llama a Yaritza', has) === 'llama a Yaritza', 'nombre mal oído en una llamada');
check(pickByContacts('llama a Jaricha', 'llama a Pedro', has) === 'llama a Jaricha', 'si whisper tampoco acierta, vale lo oído');
check(pickByContacts('Jaritsa', 'Yaritza', has) === 'Jaritsa', 'si lo oído ya lleva al contacto, no se toca');
check(pickByContacts('Charicha', 'Yaritza', has) === 'Yaritza', 'nombre dicho solo, mal oído');
check(pickByContacts('qué hora es', 'Yaritza', has) === 'qué hora es', 'una frase distinta no se cambia por un contacto');
check(!needsContactCheck('sí', has) && !needsContactCheck('anota comprar pan', has), 'respuestas y otras órdenes no se repasan');
check(!needsContactCheck('cuál fue el resultado del partido de ayer de la universidad', has), 'una frase larga no se repasa');
check(goesToWeb('cuál fue el resultado del partido de ayer') && !goesToWeb('llama a Yaritza') && !goesToWeb('sí') && !goesToWeb('cuántos modelos tengo'), 'con el globo, las órdenes no van a internet');
done();
