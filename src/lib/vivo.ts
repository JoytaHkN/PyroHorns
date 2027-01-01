/** P097: las cuentas de las animaciones de «objetos vivos» (`components/vivo.tsx`), sin nada de pantalla para poder probarlas. */

/** De 0 a 100: lo que se pasa se recorta y lo que no es un número cuenta como 0. Es la parte llena de una barra. */
export function llenado(percent: number): number {
  return Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
}

/** Un valor intermedio entre dos números según cuánto de la animación va (0 a 1). */
export const entre = (desde: number, hasta: number, avance: number): number => desde + (hasta - desde) * Math.max(0, Math.min(1, avance));
