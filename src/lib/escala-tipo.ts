/**
 * Escala tipográfica (P133, pedido 3 del video: «de doce a cuatro»). La app tenía 20 tamaños sueltos; `T` los lleva al más
 * cercano de esta escala. Lo muy pequeño (≤ 10, solo rótulos de barra) no se toca.
 */
export const ESCALA_TIPO = { apoyo: 12, cuerpo: 15, titulo: 20, grande: 30, heroe: 40 } as const;

export function tamanoDeEscala(n: number): number {
  if (n < 11) return n;
  if (n < 14) return ESCALA_TIPO.apoyo;
  if (n < 18) return ESCALA_TIPO.cuerpo;
  if (n < 26) return ESCALA_TIPO.titulo;
  if (n < 36) return ESCALA_TIPO.grande;
  return n < 52 ? ESCALA_TIPO.heroe : n;
}

/** Espacio en múltiplos de 8 (pedido 2 del video). */
export const ESPACIO = { s: 8, m: 16, l: 24, xl: 32 } as const;
