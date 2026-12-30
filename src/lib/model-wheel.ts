/** Cuentas de la rueda de modelos (R6 y R7), sin React, para poder probarlas. */

export interface WheelOption {
  id: string;
  label: string;
  hint?: string | undefined;
}

/** Alto de cada fila: nombre (14) y pista (11) con su interlineado, más aire; crece con el tamaño de letra para no cortar. */
export function wheelItemHeight(uiFontScale: number, systemFontScale: number): number {
  return Math.max(44, Math.round(46 * uiFontScale * systemFontScale));
}

/** La fila que queda en la franja del centro tras desplazar `y` puntos (con relleno de media rueda arriba y abajo). */
export function wheelIndexAt(y: number, itemHeight: number, count: number): number {
  if (count <= 0) return -1;
  return Math.max(0, Math.min(count - 1, Math.round(y / itemHeight)));
}

/** El paso de las flechas: sin elección, ▼ va al primero y ▲ al último; nunca se sale de la lista. */
export function wheelStep(options: readonly WheelOption[], value: string | null, delta: number): WheelOption | undefined {
  if (!options.length) return undefined;
  const at = options.findIndex((o) => o.id === value);
  const next = at < 0 ? (delta > 0 ? 0 : options.length - 1) : at + delta;
  return options[Math.max(0, Math.min(options.length - 1, next))];
}
