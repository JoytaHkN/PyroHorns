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
export const TAMANO_ROTULO = 11;

/**
 * Ancho de una línea del nombre, en «em»: lo que mide la palabra más ancha de todos los nombres en Sora Medium (6,6 em) con un poco de holgura.
 * `tests/favoritos.test.ts` comprueba que cada nombre cabe así en dos líneas, sin partir ninguna palabra.
 */
export const ANCHO_ROTULO_EM = 6.9;

/**
 * El ancho de cada favorito (lo que ocupa su nombre) con la escala de letra de Ajustes: el texto se redondea igual que en `T`, así
 * «Enorme» no parte las palabras. Nunca menos que el icono con su margen.
 */
export const anchoDeAtajo = (escala: number): number => Math.max(60, Math.ceil(Math.round(TAMANO_ROTULO * escala) * ANCHO_ROTULO_EM));
