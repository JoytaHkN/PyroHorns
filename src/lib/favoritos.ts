/**
 * Favoritos de Explorar (pedido del usuario, 2026-12-27): las funciones que fija junto al buscador, elegidas entre todas las del
 * registro (`lib/herramientas.ts`). Aquí solo hay lógica pura (sin React ni almacenamiento) para probarla en node; la lista vive en
 * `store/favoritos.ts` y las pantallas, en `components/favoritos.tsx`.
 */
import { CATEGORIAS, HERRAMIENTAS, buscarHerramientas, type CategoriaInfo, type Herramienta } from './herramientas';

/** Agrega el `id` al final si no estaba y lo quita si estaba. Devuelve una lista nueva; la original no se toca. */
export function alternarFavorito(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/**
 * Pasa los `id` guardados a herramientas, en el orden en que se eligieron. Ignora los repetidos y los que ya no están en el registro
 * (una función que una versión futura quite no debe romper Explorar; si vuelve, vuelve también como favorita).
 */
export function favoritasDe(ids: readonly string[]): Herramienta[] {
  const out: Herramienta[] = [];
  const vistos = new Set<string>();
  for (const id of ids) {
    if (vistos.has(id)) continue;
    vistos.add(id);
    const h = HERRAMIENTAS.find((x) => x.id === id);
    if (h) out.push(h);
  }
  return out;
}

export interface GrupoElegible {
  categoria: CategoriaInfo;
  items: Herramienta[];
}

/**
 * Lo que ofrece el selector: todas las funciones del registro, agrupadas por categoría (en el orden de Explorar) y filtradas con la
 * misma búsqueda de Explorar (título o id, sin tildes ni mayúsculas). Las categorías sin coincidencias no salen.
 */
export function gruposParaElegir(term: string): GrupoElegible[] {
  const hallados = new Set(buscarHerramientas(term).map((h) => h.id));
  return CATEGORIAS.map((categoria) => ({
    categoria,
    items: HERRAMIENTAS.filter((h) => h.categoria === categoria.id && hallados.has(h.id)),
  })).filter((g) => g.items.length > 0);
}

/** El nombre que va bajo el icono de un favorito: el corto si la función lo trae, y si no, su título. */
export const nombreCorto = (h: Pick<Herramienta, 'titulo' | 'corto'>): string => h.corto?.trim() || h.titulo;

/** Tamaño de letra (antes de la escala de Ajustes) del nombre bajo el icono. */
export const TAMANO_ROTULO = 10;

/**
 * Ancho de una línea del nombre, en «em»: lo que mide la palabra más ancha de todos los nombres en Sora Medium (6,6 em) con un poco de holgura.
 * `tests/favoritos.test.ts` comprueba que cada nombre cabe así en dos líneas, sin partir ninguna palabra.
 */
export const ANCHO_ROTULO_EM = 6.8;

/**
 * El ancho mínimo de cada favorito (lo que ocupa su nombre) con la escala de letra de Ajustes: el texto se redondea igual que en `T`, así
 * «Enorme» no parte las palabras. Nunca menos que el icono con su margen.
 */
export const anchoDeAtajo = (escala: number): number => Math.max(60, Math.ceil(Math.round(TAMANO_ROTULO * escala) * ANCHO_ROTULO_EM));

/**
 * Cuánto se sale la fila de favoritos hacia cada lado del relleno de la pantalla (dp). Cada acceso mide al menos lo que su nombre y es más
 * ancho que su icono, así que sin esta salida un teléfono de ≈ 360 dp solo deja cuatro por fila y entre un icono y el siguiente quedan
 * ≈ 28 dp; con ella caben cinco, el primer icono queda a ras del título «Favoritos» y el último, a la misma distancia del borde derecho.
 */
export const SALIDA_FILA = 10;

/**
 * La cuadrícula de favoritos para una fila de `disponible` dp (lo que mide la fila ya dibujada) y la escala de letra de Ajustes: cuántos
 * accesos caben por fila y cuánto mide cada celda. Se reparte el ancho entero, así que no sobra un hueco a la derecha, y nunca se baja
 * del mínimo de `anchoDeAtajo` (si no cupiera ni uno, sale una columna y el nombre no se parte). Antes de medir (`disponible` 0) se
 * supone una fila de cuatro, como era antes de medirla.
 */
export function rejillaDeAtajos(disponible: number, escala: number): { columnas: number; celda: number } {
  const minimo = anchoDeAtajo(escala);
  if (!(disponible > 0)) return { columnas: 4, celda: minimo };
  const columnas = Math.max(1, Math.floor(disponible / minimo));
  return { columnas, celda: Math.max(minimo, Math.floor(disponible / columnas)) };
}
