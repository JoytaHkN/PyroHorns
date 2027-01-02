import { NOVEDADES, NOVEDADES_TITULO } from '@/data/novedades';

/** Se avisa solo tras actualizar: hubo una versión anterior (no es la primera vez) y es distinta de la actual. */
export function debeMostrarNovedades(anterior: string | null, actual: string): boolean {
  return anterior !== null && anterior !== actual && NOVEDADES.length > 0;
}

export function textoNovedades(): { titulo: string; mensaje: string } {
  return { titulo: NOVEDADES_TITULO, mensaje: NOVEDADES.map((n) => `• ${n}`).join('\n\n') };
}
