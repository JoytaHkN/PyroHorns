/**
 * Líneas de un texto tal como las dibujó Android. Puro, sin React Native.
 *
 * Android parte una palabra a mitad («Nueva conv / ersación») cuando esa palabra es más ancha que la caja: no hay opción de
 * texto que lo impida, y el «encoger para caber» de React Native solo mira cuántas líneas salen y la altura, nunca si una
 * palabra quedó partida (probadora Grace: letra del sistema al 200 % y «Muy grande» en la app). Así que se detecta después de
 * medir y se baja el tamaño por pasos hasta que quepa.
 */

/** Caracteres tras los que Android puede cortar una línea sin que sea a mitad de palabra. */
const CORTE_ADMITIDO = /[-–—/­:]$/;

/**
 * ¿Alguna línea (menos la última, que puede llevar «…») termina a mitad de una palabra?
 * `lineas` son los textos de cada línea en orden; el final de una línea no trae sus espacios (Android los quita).
 */
export function cortaPalabra(texto: string, lineas: readonly string[]): boolean {
  let cursor = 0;
  for (const linea of lineas.slice(0, -1)) {
    if (!linea || CORTE_ADMITIDO.test(linea)) continue;
    const inicio = texto.indexOf(linea, cursor);
    // La línea no coincide con el texto (un guion puesto por Android, una marca…): no se sabe, no se toca.
    if (inicio < 0) continue;
    cursor = inicio + linea.length;
    const siguiente = texto.charAt(cursor);
    if (siguiente && !/\s/.test(siguiente)) return true;
  }
  return false;
}

/** El tamaño siguiente al bajar por pasos (por ejemplo de 0,1), sin pasar del suelo. */
export function bajarTamano(actual: number, paso: number, suelo: number): number {
  return Math.max(suelo, Math.round((actual - paso) * 100) / 100);
}
