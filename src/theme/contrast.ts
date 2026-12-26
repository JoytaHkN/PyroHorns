/**
 * Contraste de color (WCAG 2.x) para que el texto se lea en los dos modos: elegir texto claro u oscuro sobre un color, o
 * acercar un color de estado (verde, ámbar…) al negro o al blanco hasta que se lea sobre el fondo.
 */

/** Texto oscuro sobre colores claros (casi negro, como el de la paleta clara). */
export const DARK_TEXT = '#141414';
export const LIGHT_TEXT = '#FFFFFF';

type Rgb = [number, number, number];

function parse(color: string): Rgb | null {
  const hex = color.trim().replace(/^#/, '');
  if (!/^[0-9a-f]+$/i.test(hex)) return null;
  if (hex.length === 3 || hex.length === 4) return [0, 1, 2].map((i) => parseInt(hex[i]! + hex[i]!, 16)) as Rgb;
  if (hex.length === 6 || hex.length === 8) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  return null;
}

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Luminancia relativa (0 negro, 1 blanco); null si no es un color hexadecimal. */
export function luminance(color: string): number | null {
  const rgb = parse(color);
  if (!rgb) return null;
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** Relación de contraste entre dos colores (1 a 21). Con un color que no se entiende, 21: no se toca nada. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return 21;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** El texto (oscuro o blanco) que mejor se lee sobre un fondo de color. */
export function textOn(background: string): string {
  return contrast(DARK_TEXT, background) >= contrast(LIGHT_TEXT, background) ? DARK_TEXT : LIGHT_TEXT;
}

const hex2 = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');

/**
 * El mismo color, oscurecido (fondo claro) o aclarado (fondo oscuro) lo justo para llegar al contraste pedido: 4,5 para
 * texto normal y 3 para texto grande. Si ya se lee, no cambia.
 */
export function legibleOn(color: string, background: string, min = 4.5): string {
  if (contrast(color, background) >= min) return color;
  const rgb = parse(color);
  const bg = luminance(background);
  if (!rgb || bg === null) return color;
  const target = bg > 0.18 ? 0 : 255;
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const mixed = `#${rgb.map((v) => hex2(v + (target - v) * t)).join('')}`;
    if (contrast(mixed, background) >= min) return mixed;
  }
  return target === 0 ? DARK_TEXT : LIGHT_TEXT;
}
