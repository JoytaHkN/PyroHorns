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
