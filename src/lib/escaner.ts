/**
 * Escáner de documentos (pedido del 2026-12-14: «lo más parecido a CamScanner»): modos, filtros y la geometría de las esquinas. El procesado de la
 * imagen (detectar el papel, enderezar, quitar sombras) vive en `PyroHornsScanner.kt` (algoritmo propio, validado en `scripts/scanner/`). Puro.
 */

export type FilterId = 'magic' | 'vivid' | 'gray' | 'bw' | 'recibo' | 'original';

export const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'magic', label: 'Mágico' },
  { id: 'vivid', label: 'Color' },
  { id: 'gray', label: 'Gris' },
  { id: 'bw', label: 'B/N' },
  { id: 'recibo', label: 'Recibo' },
  { id: 'original', label: 'Original' },
];

export type ModeId = 'documento' | 'identificacion' | 'recibo' | 'pizarra';

export interface Mode {
  id: ModeId;
  label: string;
  emoji: string;
  filter: FilterId;
  /** Lo mínimo que ocupa el papel en la foto (una credencial es chica). */
  minArea: number;
  /** Cuántas caras se piden: una identificación lleva frente y reverso. */
  sides: 1 | 2;
  hint: string;
}

export const MODES: Mode[] = [
  { id: 'documento', label: 'Documento', emoji: '📄', filter: 'magic', minArea: 0.06, sides: 1, hint: 'Hojas, apuntes, contratos. Pon el papel sobre una mesa que contraste.' },
  { id: 'identificacion', label: 'Identificación', emoji: '🪪', filter: 'magic', minArea: 0.03, sides: 2, hint: 'Carnet o licencia: frente y reverso quedan en una sola hoja.' },
  { id: 'recibo', label: 'Recibo', emoji: '🧾', filter: 'recibo', minArea: 0.03, sides: 1, hint: 'Boletas y recibos largos, en alto contraste.' },
  { id: 'pizarra', label: 'Pizarra', emoji: '🧑‍🏫', filter: 'vivid', minArea: 0.08, sides: 1, hint: 'Pizarras y láminas con color.' },
];

export const modeOf = (id: ModeId): Mode => MODES.find((m) => m.id === id)!;

/** Esquinas [x0,y0,…,x3,y3] en el orden arriba-izq, arriba-der, abajo-der, abajo-izq. */
export function orderCorners(c: number[]): number[] {
  const pts: [number, number][] = [[c[0]!, c[1]!], [c[2]!, c[3]!], [c[4]!, c[5]!], [c[6]!, c[7]!]];
  const sum = pts.map(([x, y]) => x + y);
  const diff = pts.map(([x, y]) => y - x);
  const tl = pts[sum.indexOf(Math.min(...sum))]!;
  const br = pts[sum.indexOf(Math.max(...sum))]!;
  const tr = pts[diff.indexOf(Math.min(...diff))]!;
  const bl = pts[diff.indexOf(Math.max(...diff))]!;
  return [...tl, ...tr, ...br, ...bl];
}

/** Las esquinas dentro de la imagen. */
export const clampCorners = (c: number[], w: number, h: number): number[] => c.map((v, i) => Math.min(i % 2 ? h : w, Math.max(0, v)));

const area = (c: number[]): number => {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const [x1, y1, x2, y2] = [c[i * 2]!, c[i * 2 + 1]!, c[((i + 1) % 4) * 2]!, c[((i + 1) % 4) * 2 + 1]!];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
};

/** ¿Forman un cuadrilátero que sirve? Sin cruzarse (convexo) y con un tamaño razonable. */
export function validQuad(c: number[], w: number, h: number): boolean {
  if (c.length !== 8 || c.some((v) => !Number.isFinite(v))) return false;
  if (area(c) < 0.02 * w * h) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay, bx, by, cx, cy] = [c[i * 2]!, c[i * 2 + 1]!, c[((i + 1) % 4) * 2]!, c[((i + 1) % 4) * 2 + 1]!, c[((i + 2) % 4) * 2]!, c[((i + 2) % 4) * 2 + 1]!];
    const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (cross === 0) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
}

/** Cómo se ve una imagen de `w`×`h` dentro de una caja de `cw`×`ch` (ajustada, centrada): escala y desplazamiento. */
export function fit(w: number, h: number, cw: number, ch: number): { scale: number; ox: number; oy: number } {
  const scale = Math.min(cw / w, ch / h);
  return { scale, ox: (cw - w * scale) / 2, oy: (ch - h * scale) / 2 };
}

export const toView = (c: number[], f: { scale: number; ox: number; oy: number }): number[] => c.map((v, i) => (i % 2 ? v * f.scale + f.oy : v * f.scale + f.ox));
export const fromView = (x: number, y: number, f: { scale: number; ox: number; oy: number }): [number, number] => [(x - f.ox) / f.scale, (y - f.oy) / f.scale];

export const LOUPE_SIZE = 124;
export const LOUPE_ZOOM = 3.5;

/** Dónde se pone la lupa en pantalla: por encima del dedo (que no la tape) y, si no cabe arriba, a un lado; siempre dentro de la caja. */
export function loupePlace(vx: number, vy: number, box: { w: number; h: number }, size = LOUPE_SIZE, gap = 64): { left: number; top: number } {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  let top = vy - gap - size;
  let left = vx - size / 2;
  if (top < 6) {
    // Pegada al borde de arriba: se pasa a un lado del dedo, en el lado con más sitio.
    top = clamp(vy - size / 2, 6, box.h - size - 6);
    left = vx > box.w / 2 ? vx - gap - size : vx + gap;
  }
  return { left: clamp(left, 6, box.w - size - 6), top: clamp(top, 6, box.h - size - 6) };
}

/** Dentro de la lupa: dónde va la foto ampliada para que la esquina (en píxeles de la imagen) quede en el centro. */
export function loupeImage(corner: [number, number], imgW: number, imgH: number, scale: number, size = LOUPE_SIZE, zoom = LOUPE_ZOOM): { left: number; top: number; width: number; height: number; k: number } {
  const k = scale * zoom;
  return { left: size / 2 - corner[0] * k, top: size / 2 - corner[1] * k, width: imgW * k, height: imgH * k, k };
}

/** Toda la foto menos un margen: para cuando no se encuentra el papel. */
export const wholePhoto = (w: number, h: number, inset = 0.03): number[] => [inset * w, inset * h, (1 - inset) * w, inset * h, (1 - inset) * w, (1 - inset) * h, inset * w, (1 - inset) * h];

export interface Hit {
  page: number;
  count: number;
  snippet: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Dónde aparecen las palabras buscadas (todas, sin tildes ni mayúsculas) y un trozo de texto alrededor. */
export function searchPages(texts: string[], query: string): Hit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: Hit[] = [];
  texts.forEach((text, page) => {
    const flat = fold(text);
    if (!words.every((w) => flat.includes(w))) return;
    const count = words.reduce((n, w) => n + flat.split(w).length - 1, 0);
    const at = flat.indexOf(words[0]!);
    const start = Math.max(0, at - 40);
    hits.push({ page, count, snippet: `${start > 0 ? '…' : ''}${text.replace(/\s+/g, ' ').slice(start, at + 90).trim()}` });
  });
  return hits.sort((a, b) => b.count - a.count);
}

/** «Escaneo 2026-12-14 17-30.pdf». */
export function pdfName(d: Date, prefix = 'Escaneo'): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${prefix} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}.pdf`;
}
