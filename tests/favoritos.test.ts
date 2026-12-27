// Favoritos de Explorar: alternar, resolver los id guardados y lo que ofrece el selector (todas las funciones, agrupadas y con búsqueda).
import { alternarFavorito, favoritasDe, gruposParaElegir } from '@/lib/favoritos';
import { CATEGORIAS, HERRAMIENTAS } from '@/lib/herramientas';
import { useFavoritos } from '@/store/favoritos';
import { check, done } from './helpers';

const [a, b, c] = HERRAMIENTAS;
if (!a || !b || !c) throw new Error('El registro de herramientas está vacío');

// --- alternar ---
const base = [a.id];
check(alternarFavorito([], a.id).join() === a.id, 'alternar: agrega a una lista vacía');
check(alternarFavorito(base, b.id).join() === `${a.id},${b.id}`, 'alternar: agrega al final, sin mover lo que había');
check(alternarFavorito([a.id, b.id, c.id], b.id).join() === `${a.id},${c.id}`, 'alternar: quita del medio y conserva el orden del resto');
check(alternarFavorito([a.id], a.id).length === 0, 'alternar: quitar el único deja la lista vacía');
check(alternarFavorito(alternarFavorito([a.id], b.id), b.id).join() === a.id, 'alternar: agregar y volver a tocar lo deja como estaba');
alternarFavorito(base, b.id);
check(base.length === 1 && base[0] === a.id, 'alternar: no modifica la lista original');

// --- resolver los id guardados ---
check(favoritasDe([]).length === 0, 'resolver: sin favoritos, lista vacía');
check(favoritasDe([c.id, a.id]).map((h) => h.id).join() === `${c.id},${a.id}`, 'resolver: respeta el orden en que se eligieron');
check(favoritasDe([a.id, 'no-existe', b.id]).map((h) => h.id).join() === `${a.id},${b.id}`, 'resolver: ignora un id que ya no está en el registro');
check(favoritasDe([a.id, a.id, b.id, a.id]).map((h) => h.id).join() === `${a.id},${b.id}`, 'resolver: no repite una función');
check(favoritasDe(['no-existe']).length === 0, 'resolver: si ninguno existe, lista vacía y sin error');
check(favoritasDe([a.id])[0] === a, 'resolver: devuelve la misma herramienta del registro (con su ruta)');

// --- selector: todas las funciones, agrupadas ---
const todos = gruposParaElegir('');
const idsOfrecidos = todos.flatMap((g) => g.items.map((h) => h.id));
check(idsOfrecidos.length === HERRAMIENTAS.length, `selector: ofrece las ${HERRAMIENTAS.length} funciones de la app`);
check(new Set(idsOfrecidos).size === idsOfrecidos.length, 'selector: ninguna función sale dos veces');
check(HERRAMIENTAS.every((h) => idsOfrecidos.includes(h.id)), 'selector: no falta ninguna función');
check(todos.every((g) => g.items.length > 0), 'selector: no muestra categorías vacías');
check(todos.every((g) => g.items.every((h) => h.categoria === g.categoria.id)), 'selector: cada función está en su categoría');
const ordenCat = CATEGORIAS.map((x) => x.id).filter((id) => todos.some((g) => g.categoria.id === id));
check(todos.map((g) => g.categoria.id).join() === ordenCat.join(), 'selector: las categorías van en el mismo orden que Explorar');
check(gruposParaElegir('   ').flatMap((g) => g.items).length === HERRAMIENTAS.length, 'selector: una búsqueda en blanco no filtra');

// --- selector: búsqueda ---
const unica = HERRAMIENTAS.find((h) => h.titulo.length > 5);
if (unica) {
  const rastro = gruposParaElegir(unica.titulo.toUpperCase()).flatMap((g) => g.items.map((h) => h.id));
  check(rastro.includes(unica.id), 'búsqueda: encuentra por el título sin importar las mayúsculas');
}
const conTilde = HERRAMIENTAS.find((h) => /[áéíóúñ]/i.test(h.titulo));
if (conTilde) {
  const sinTilde = conTilde.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  check(gruposParaElegir(sinTilde).flatMap((g) => g.items.map((h) => h.id)).includes(conTilde.id), 'búsqueda: encuentra aunque se escriba sin tilde');
}
check(gruposParaElegir('zzzz-no-existe').length === 0, 'búsqueda: sin coincidencias no queda ningún grupo');
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const parte = norm(a.titulo).slice(0, 4);
const filtrado = gruposParaElegir(parte).flatMap((g) => g.items);
check(filtrado.length > 0 && filtrado.length < HERRAMIENTAS.length, 'búsqueda: una parte del título deja solo algunas funciones');
check(filtrado.every((h) => norm(h.titulo).includes(parte) || norm(h.id).includes(parte)), 'búsqueda: todas las que quedan coinciden con lo escrito');

// --- el almacén guarda en el mismo orden y alterna ---
useFavoritos.getState().toggle(b.id);
useFavoritos.getState().toggle(a.id);
check(useFavoritos.getState().ids.join() === `${b.id},${a.id}`, 'almacén: guarda los favoritos en el orden elegido');
useFavoritos.getState().toggle(b.id);
check(useFavoritos.getState().ids.join() === a.id, 'almacén: tocar un favorito lo quita');
useFavoritos.getState().toggle(a.id);
check(useFavoritos.getState().ids.length === 0, 'almacén: queda vacío al quitarlos todos');

done();
