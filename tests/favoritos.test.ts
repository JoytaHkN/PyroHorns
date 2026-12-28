// Favoritos de Explorar: alternar, resolver los id guardados y lo que ofrece el selector (todas las funciones, agrupadas y con búsqueda).
import { readFileSync } from 'node:fs';
import { alternarFavorito, ANCHO_ROTULO_EM, anchoDeAtajo, favoritasDe, gruposParaElegir, nombreCorto, rejillaDeAtajos, SALIDA_FILA, TAMANO_ROTULO } from '@/lib/favoritos';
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

// --- el nombre bajo el icono: legible, sin partir palabras, en dos líneas como mucho ---
check(nombreCorto({ titulo: 'Taller' }) === 'Taller' && nombreCorto({ titulo: 'Bandit: hackear jugando', corto: 'Bandit' }) === 'Bandit', 'nombre: el corto si lo hay, y si no el título');
check(nombreCorto({ titulo: 'Taller', corto: '  ' }) === 'Taller', 'nombre: un corto en blanco no cuenta');
check(TAMANO_ROTULO === 10, 'nombre: va a 10 sp (con 11 la palabra más ancha ya no cabe en cinco por fila en un teléfono de 362 dp)');
check(anchoDeAtajo(1) === 68 && anchoDeAtajo(0.88) === 62 && anchoDeAtajo(1.15) === 82 && anchoDeAtajo(1.3) === 89, 'ancho mínimo: crece con el tamaño de letra de Ajustes (chica, normal, grande, enorme)');
check(anchoDeAtajo(0.5) >= 60, 'ancho mínimo: nunca menos que el icono con su margen');

// --- la cuadrícula: cuántos accesos caben por fila y cuánto mide cada uno (pedido del 2026-12-27: «reduce el espacio entre los favoritos») ---
// Un teléfono de 362 dp: Explorar le deja 16 dp de relleno por lado y la fila se sale `SALIDA_FILA` más hacia cada lado.
const fila362 = 362 - 2 * 16 + 2 * SALIDA_FILA;
const sinSalida = fila362 - 2 * SALIDA_FILA;
check(rejillaDeAtajos(fila362, 1).columnas === 5 && rejillaDeAtajos(fila362, 1).celda === 70, 'rejilla: en un teléfono de 362 dp caben cinco por fila, de 70 dp cada uno');
check(rejillaDeAtajos(sinSalida, 1).columnas === 4 && rejillaDeAtajos(sinSalida, 1).celda === 82, 'rejilla: sin la salida de la fila solo caben cuatro, de 82 dp (el hueco de ≈ 28 dp entre iconos que se quería quitar)');
check(Math.ceil(10 / rejillaDeAtajos(fila362, 1).columnas) === 2 && Math.ceil(10 / rejillaDeAtajos(sinSalida, 1).columnas) === 3, 'rejilla: nueve favoritos y «Editar» ocupan dos filas en vez de tres');
check(rejillaDeAtajos(fila362, 1.15).columnas === 4 && rejillaDeAtajos(fila362, 1.15).celda === 87, 'rejilla: con letra «Grande» caben cuatro, de 87 dp');
check(rejillaDeAtajos(fila362, 1.3).columnas === 3 && rejillaDeAtajos(fila362, 1.3).celda === 116, 'rejilla: con letra «Enorme» caben tres, de 116 dp');
check(rejillaDeAtajos(0, 1).columnas === 4 && rejillaDeAtajos(0, 1).celda === anchoDeAtajo(1) && rejillaDeAtajos(Number.NaN, 1).columnas === 4, 'rejilla: antes de medir la fila supone cuatro con el ancho mínimo');
check(rejillaDeAtajos(40, 1).columnas === 1 && rejillaDeAtajos(40, 1).celda === anchoDeAtajo(1), 'rejilla: si no cabe ni uno, una columna del ancho mínimo (el nombre no se parte)');
let rejillaOk = true;
for (const escala of [0.88, 1, 1.15, 1.3]) {
  for (let ancho = 200; ancho <= 900; ancho += 7) {
    const { columnas, celda } = rejillaDeAtajos(ancho, escala);
    // Nunca menos que el mínimo, nunca más ancho que la fila y sin hueco a la derecha (sobra menos de 1 dp por columna).
    if (celda < anchoDeAtajo(escala) || columnas * celda > ancho || ancho - columnas * celda >= columnas) rejillaOk = false;
  }
}
check(rejillaOk, 'rejilla: de 200 a 900 dp y con las cuatro letras de Ajustes, cada celda cabe, cabe el nombre y no sobra un hueco');

// Ancho de cada letra en Sora Medium (la letra de la app), en «em»: se midió en el archivo de la fuente (Sora_500Medium.ttf). Lo que no esté aquí se
// cuenta ancho (0,75) para no quedarse corto.
const EM: Record<string, number> = {
  'a': 0.581, 'b': 0.694, 'c': 0.608, 'd': 0.694, 'e': 0.616, 'f': 0.38, 'g': 0.679, 'h': 0.644, 'i': 0.317, 'j': 0.324, 'k': 0.595, 'l': 0.296,
  'm': 0.973, 'n': 0.644, 'o': 0.678, 'p': 0.694, 'q': 0.694, 'r': 0.414, 's': 0.543, 't': 0.429, 'u': 0.634, 'v': 0.572, 'w': 0.873, 'x': 0.574,
  'y': 0.555, 'z': 0.493, 'ñ': 0.644, 'á': 0.581, 'é': 0.616, 'í': 0.317, 'ó': 0.678, 'ú': 0.634, 'ü': 0.634, 'A': 0.765, 'B': 0.684, 'C': 0.797,
  'D': 0.788, 'E': 0.598, 'F': 0.56, 'G': 0.832, 'H': 0.803, 'I': 0.32, 'J': 0.641, 'K': 0.703, 'L': 0.549, 'M': 0.937, 'N': 0.858, 'O': 0.865,
  'P': 0.649, 'Q': 0.865, 'R': 0.71, 'S': 0.682, 'T': 0.602, 'U': 0.785, 'V': 0.719, 'W': 1.052, 'X': 0.705, 'Y': 0.654, 'Z': 0.652, 'Ñ': 0.858,
  'Á': 0.765, 'É': 0.598, 'Í': 0.32, 'Ó': 0.865, 'Ú': 0.785, '0': 0.75, '1': 0.423, '2': 0.623, '3': 0.62, '4': 0.652, '5': 0.63, '6': 0.668,
  '7': 0.585, '8': 0.647, '9': 0.668, ' ': 0.222, '.': 0.266, ':': 0.266, ',': 0.266, ';': 0.266, '-': 0.506, '(': 0.382, ')': 0.382, '/': 0.365,
  '&': 0.702, '+': 0.592, "'": 0.264,
};
const em = (texto: string) => [...texto.normalize('NFC')].reduce((n, ch) => n + (EM[ch] ?? 0.75), 0);
/** Cuántas líneas ocupa el nombre al ajustar por palabras a `limite` em; null si una palabra sola no cabe (se partiría a mitad). */
function lineas(texto: string, limite: number): number | null {
  let n = 1;
  let actual = '';
  for (const palabra of texto.split(' ')) {
    if (em(palabra) > limite) return null;
    const probar = actual ? `${actual} ${palabra}` : palabra;
    if (actual && em(probar) > limite) {
      n++;
      actual = palabra;
    } else actual = probar;
  }
  return n;
}
for (const h of HERRAMIENTAS) {
  const nombre = nombreCorto(h);
  const n = lineas(nombre, ANCHO_ROTULO_EM);
  check(n !== null && n <= 2, `nombre de «${h.id}»: «${nombre}» cabe en dos líneas sin partir palabras${n === null ? ' (una palabra es demasiado larga: ponle un `corto`)' : n > 2 ? ` (ocupa ${n} líneas: ponle un \`corto\`)` : ''}`);
}
const nombres = HERRAMIENTAS.map((h) => nombreCorto(h).toLowerCase());
check(new Set(nombres).size === nombres.length, 'nombre: dos funciones no se llaman igual bajo el icono');
check(HERRAMIENTAS.every((h) => h.corto === undefined || (h.corto.trim().length > 0 && h.corto.length < h.titulo.length)), 'nombre: un corto es de verdad más corto que el título');
check(lineas('Documentos', ANCHO_ROTULO_EM) === 1 && lineas('Apps predeterminadas', ANCHO_ROTULO_EM) === null, 'la medida distingue lo que cabe de lo que se partiría');
// La celda mínima (ANCHO_ROTULO_EM) deja holgura sobre la palabra más ancha: si una función nueva se la come, que falle y se le ponga un `corto`.
const masAncha = Math.max(...HERRAMIENTAS.flatMap((h) => nombreCorto(h).split(' ').map(em)));
check(masAncha + 0.15 <= ANCHO_ROTULO_EM, `holgura: la palabra más ancha mide ${masAncha.toFixed(2)} em y la celda mínima ${ANCHO_ROTULO_EM} em (hacen falta 0,15 em de holgura)`);

// --- la pantalla: la fila se mide, y ninguna categoría arranca desplegada ---
const leer = (file: string) => readFileSync(file, 'utf8');
const pantalla = leer('src/components/favoritos.tsx');
check(/rejillaDeAtajos\(medida, escala\)/.test(pantalla) && /onLayout=/.test(pantalla) && /marginHorizontal: -SALIDA_FILA/.test(pantalla), 'pantalla: la fila mide su ancho al dibujarse y se sale de los márgenes lo que dice SALIDA_FILA');
check(!/columnGap/.test(pantalla), 'pantalla: sin separación fija entre columnas (el ancho se reparte entero entre los accesos)');
check(/const ICONO = 60/.test(pantalla) && /rowGap: 0/.test(pantalla), 'pantalla: recuadros más anchos y sin separación vertical adicional');
for (const archivo of ['src/app/explorar.tsx', 'src/components/explorer-sidebar.tsx']) {
  const fuente = leer(archivo);
  check(/useState<Categoria \| null>\(null\)/.test(fuente) && !/useState<Categoria \| null>\('/.test(fuente), `${archivo}: ninguna categoría arranca desplegada`);
}

done();
