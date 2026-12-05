// P37-6: buscar en toda la agenda por una parte del nombre. Nombres inventados.
import { searchContactIndex, type ContactEntry } from '@/lib/assistant/contact-search';
import { check, done } from './helpers';

const book: ContactEntry[] = ['Muñoz Ávila', 'Pala Fer', 'Pablo Ríos', 'Paloma', 'Ana Soto', 'Anaís Vega', 'Víctor', 'Héctor Paz', 'Tía Rosa Elena del Campo Verde'].map((name, i) => ({
  id: String(i),
  name,
  starred: name === 'Paloma',
  phone: true,
}));
const find = (q: string) => searchContactIndex(q, book).map((c) => c.name);

check(find('pala')[0] === 'Pala Fer', 'una palabra completa va primero');
check(find('pa').includes('Pablo Ríos') && find('pa').includes('Paloma') && find('pa')[0] === 'Paloma', 'una parte acota, con favoritos primero');
check(find('ana')[0] === 'Ana Soto' && find('ana').includes('Anaís Vega'), '«ana» encuentra Ana y Anaís');
check(find('soto ana').join() === 'Ana Soto', 'el orden de las palabras no importa');
check(find('Bictor')[0] === 'Víctor' && find('Ector')[0] === 'Héctor Paz', 'por sonido: b/v y h muda');
check(find('pabblo')[0] === 'Pablo Ríos', 'una letra de más');
check(find('zzz').length === 0 && find('').length === 0 && find('qqq').length === 0, 'sin parecido, nada');
// P88: el dictado oye bien parte de un nombre largo y confunde el resto.
check(find('rosa campo xilofono').join() === 'Tía Rosa Elena del Campo Verde', 'nombre largo: basta con casar la mitad de lo dicho');
check(find('rosa xilofono trompeta').length === 0, 'menos de la mitad no basta');
check(find('ana soto').join() === 'Ana Soto', 'si alguien casa con todo, solo sale ese');
check(find('Mugno')[0] === 'Muñoz Ávila', 'P97: «gn» suena como «ñ»');
done();
