/**
 * Vidrio traslúcido (P132/P133). Lógica pura, sin React: qué tan transparente es una tarjeta según el nivel elegido,
 * las ventanas de la escena nocturna y el contraste del texto sobre el vidrio (se prueba en `tests/vidrio.test.ts`).
 */
export type NivelVidrio = 'completo' | 'ligero' | 'apagado';
export type FondoApp = 'escena' | 'aurora' | 'foto';

export const NIVELES_VIDRIO: { id: NivelVidrio; label: string; detalle: string }[] = [
  { id: 'completo', label: 'Completo', detalle: 'Desenfoque real del fondo, como en el video' },
  { id: 'ligero', label: 'Ligero', detalle: 'Desenfoque suave y tarjetas menos transparentes; gasta menos batería' },
  { id: 'apagado', label: 'Apagado', detalle: 'Sin desenfoque: tarjetas casi opacas, como antes' },
];

export const FONDOS_APP: { id: FondoApp; label: string; detalle: string }[] = [
  { id: 'escena', label: 'Escena', detalle: 'Ciudad de noche cálida (de día, cielo claro)' },
  { id: 'aurora', label: 'Aurora viva', detalle: 'Luces de color, más intensas que antes' },
  { id: 'foto', label: 'Mi foto', detalle: 'Una imagen tuya de la galería' },
];

export function esNivelVidrio(x: unknown): x is NivelVidrio {
  return x === 'completo' || x === 'ligero' || x === 'apagado';
}
export function esFondoApp(x: unknown): x is FondoApp {
  return x === 'escena' || x === 'aurora' || x === 'foto';
}

export interface ParametrosVidrio {
  /** Fuerza del desenfoque (1–100); 0 si no hay. */
  intensity: number;
  /** Opacidad del color de la tarjeta (0–1). */
  alpha: number;
}

/**
 * `desenfoque` dice si de verdad habrá desenfoque (en Android hace falta un fondo al que apuntar): sin él, la tarjeta vuelve
 * a ser casi opaca para que el texto se lea, igual que antes.
 */
export function parametrosVidrio(nivel: NivelVidrio, oscuro: boolean, calido: boolean, desenfoque: boolean): ParametrosVidrio {
  if (nivel === 'apagado' || !desenfoque) return { intensity: 0, alpha: oscuro ? (calido ? 0.62 : 0.55) : 0.68 };
  if (nivel === 'ligero') return { intensity: 25, alpha: oscuro ? (calido ? 0.44 : 0.4) : 0.5 };
  return { intensity: 55, alpha: oscuro ? (calido ? 0.26 : 0.22) : 0.34 };
}

/** Número repetible a partir de una semilla (las ventanas de la ciudad no cambian entre dibujos). */
export function azar(semilla: number): () => number {
  let s = semilla >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface Edificio { x: number; ancho: number; alto: number; plano: 0 | 1 }

/** Siluetas de la ciudad en un lienzo de 100 de ancho: dos planos (lejos y cerca). */
export function edificios(): Edificio[] {
  const r = azar(7);
  const lista: Edificio[] = [];
  for (const plano of [0, 1] as const) {
    let x = plano === 0 ? -2 : 1;
    while (x < 100) {
      const ancho = (plano === 0 ? 7 : 9) + r() * 6;
      const alto = (plano === 0 ? 14 : 20) + r() * (plano === 0 ? 20 : 34);
      lista.push({ x, ancho, alto, plano });
      x += ancho + (plano === 0 ? 0.8 : 1.4 + r() * 2);
    }
  }
  return lista;
}

export interface Ventana { x: number; y: number; encendida: boolean }

/** Ventanas de un edificio (columnas × filas), algunas encendidas. */
export function ventanas(e: Edificio, base: number, semilla: number): Ventana[] {
  const r = azar(semilla);
  const cols = Math.max(2, Math.floor(e.ancho / 2.6));
  const filas = Math.max(2, Math.floor(e.alto / 3.2));
  const res: Ventana[] = [];
  for (let c = 0; c < cols; c++) {
    for (let f = 0; f < filas; f++) {
      res.push({ x: e.x + 1 + c * ((e.ancho - 2) / cols), y: base - e.alto + 2 + f * ((e.alto - 3) / filas), encendida: r() < (e.plano === 1 ? 0.42 : 0.3) });
    }
  }
  return res;
}

export type Rgb = readonly [number, number, number];

/** Color `capa` (con opacidad) puesto sobre `fondo`. */
export function mezclar(fondo: Rgb, capa: Rgb, alpha: number): Rgb {
  const m = (i: 0 | 1 | 2) => Math.round(capa[i] * alpha + fondo[i] * (1 - alpha));
  return [m(0), m(1), m(2)];
}

function lineal(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function luminancia(c: Rgb): number {
  return 0.2126 * lineal(c[0]) + 0.7152 * lineal(c[1]) + 0.0722 * lineal(c[2]);
}

/** Contraste WCAG entre dos colores (1 a 21). 4,5 es lo mínimo para texto normal. */
export function contraste(a: Rgb, b: Rgb): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
