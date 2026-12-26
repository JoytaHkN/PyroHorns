import { fonts } from './tokens';

/**
 * Texto justificado en toda la app (pedido del usuario, 2026-12-26: sin líneas más cortas a la derecha). El código y lo
 * monoespaciado no: al estirar los espacios se descuadran las columnas. La última línea de cada párrafo queda a la izquierda,
 * y un `textAlign` propio (centrado, a la derecha) sigue mandando.
 */
export const justified = (weight: string | undefined, fontFamily: unknown): boolean => weight !== 'mono' && fontFamily !== fonts.mono;
