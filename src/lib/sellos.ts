/**
 * Firmas y huellas propias (pedido del 2026-12-14): se fotografían sobre papel, la app deja solo la tinta (PNG transparente) y se pegan en los
 * documentos escaneados. El procesado de la imagen vive en `PyroHornsScanner.kt` (`seal` y `stamps`); aquí, las formas y la geometría. Puro.
 */

export type SealKind = 'firma' | 'huella';

export interface Seal {
  id: string;
  name: string;
  kind: SealKind;
  /** Ruta del PNG transparente. */
  path: string;
  w: number;
  h: number;
  at: number;
}

export const TINTS: { id: 'original' | 'negro' | 'azul'; label: string }[] = [
  { id: 'original', label: 'Color original' },
  { id: 'negro', label: 'Negro' },
  { id: 'azul', label: 'Azul' },
];

export const KINDS: { id: SealKind; label: string; emoji: string }[] = [
  { id: 'firma', label: 'Firma', emoji: '✍️' },
  { id: 'huella', label: 'Huella', emoji: '👆' },
];

/** Un sello puesto sobre una página: centro y ancho como fracción de la página; `aspect` = alto ÷ ancho del sello. */
export interface Stamp {
  seal: string;
  x: number;
  y: number;
  w: number;
  aspect: number;
}

/** Ancho con que se pone por primera vez (una huella es mucho más chica que una firma). */
export const startWidth = (kind: SealKind): number => (kind === 'firma' ? 0.32 : 0.15);

export const newStamp = (seal: Seal, x = 0.5, y = 0.78): Stamp => ({ seal: seal.path, x, y, w: startWidth(seal.kind), aspect: seal.h / seal.w });

const MIN_W = 0.05;
const MAX_W = 0.9;

/** El sello dentro de la página: el centro no sale del borde y el ancho tiene límites. */
export const clampStamp = (s: Stamp): Stamp => ({ ...s, x: Math.min(1, Math.max(0, s.x)), y: Math.min(1, Math.max(0, s.y)), w: Math.min(MAX_W, Math.max(MIN_W, s.w)) });

export const moveStamp = (s: Stamp, dx: number, dy: number): Stamp => clampStamp({ ...s, x: s.x + dx, y: s.y + dy });

export const resizeStamp = (s: Stamp, factor: number): Stamp => clampStamp({ ...s, w: s.w * factor });

/** Cuánto ocupa el sello a lo alto, como fracción de la página (`pageAspect` = alto ÷ ancho de la página). */
export const stampHeight = (s: Stamp, pageAspect: number): number => (s.w * s.aspect) / pageAspect;

/** Lo que recibe el procesador nativo. */
export const toNative = (stamps: Stamp[]): { seal: string; x: number; y: number; w: number }[] => stamps.map((s) => ({ seal: s.seal, x: s.x, y: s.y, w: s.w }));

export const sealName = (kind: SealKind, existing: Seal[]): string => {
  const base = kind === 'firma' ? 'Mi firma' : 'Mi huella';
  const n = existing.filter((s) => s.kind === kind).length;
  return n ? `${base} ${n + 1}` : base;
};

/** Los PNG de prueba de una sesión de edición que ya no hacen falta: todos los creados menos el que se queda (el guardado o el que se ve). */
export const leftovers = (made: string[], keep: string | null): string[] => [...new Set(made)].filter((p) => p !== keep);

/**
 * Las firmas cuya imagen ya no está. Los PNG van en `files/sellos/`, que queda fuera de las copias de seguridad de Android
 * (`plugins/with-backup-rules.js`), pero la lista de firmas sí viaja: tras restaurar en otro teléfono quedan entradas sin imagen.
 */
export const lostSeals = (seals: Seal[], exists: (path: string) => boolean): Set<string> => {
  const lost = new Set<string>();
  for (const s of seals) {
    let ok = false;
    try {
      ok = exists(s.path);
    } catch {
      ok = false;
    }
    if (!ok) lost.add(s.id);
  }
  return lost;
};

/** Nombre válido al renombrar: sin espacios sobrantes y nunca vacío (si queda vacío se conserva el anterior). */
export const validSealName = (typed: string, previous: string): string => typed.replace(/\s+/g, ' ').trim() || previous;
