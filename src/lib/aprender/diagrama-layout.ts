/**
 * P054: cómo se acomoda el diagrama de una lección al teléfono. El lienzo de la lección es fijo (320 × 190 por defecto) y antes se
 * estiraba al ancho con iconos de 38 dp y las etiquetas debajo; con letra grande, la etiqueta de un nodo caía sobre el siguiente
 * (capas apiladas a 45 de distancia). Ahora: el diagrama no pasa de una parte de la pantalla, se centra, el tamaño de los iconos
 * sale del espacio entre nodos y cada etiqueta busca un sitio libre (debajo, al costado, arriba o en diagonal) sin montarse sobre
 * otro icono ni otra etiqueta (búsqueda con vuelta atrás). Puro, para probarlo en node.
 */
import type { DNode } from './tipos';

export type Lado = 'abajo' | 'derecha' | 'izquierda' | 'arriba';

export interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Acomodo {
  scale: number;
  /** Margen a la izquierda para centrar el lienzo; `dy`, arriba. */
  dx: number;
  dy: number;
  ancho: number;
  alto: number;
  /** Diámetro de cada icono. */
  nodo: number;
  /** Por nodo: dónde va su etiqueta, su caja (en dp, dentro del diagrama) y cuántas líneas de nombre caben. */
  etiquetas: Record<string, { lado: Lado; caja: Caja; lineas: 1 | 2 }>;
}

/** La menor distancia vertical entre dos nodos de la misma columna (en unidades del lienzo); sin columnas, muy grande. */
export function separacionVertical(nodos: readonly Pick<DNode, 'x' | 'y'>[]): number {
  let min = Infinity;
  for (let i = 0; i < nodos.length; i++)
    for (let j = i + 1; j < nodos.length; j++) {
      const a = nodos[i]!;
      const b = nodos[j]!;
      if (Math.abs(a.x - b.x) < 60) min = Math.min(min, Math.abs(a.y - b.y) || Infinity);
    }
  return min;
}

/** La menor distancia horizontal entre nodos de la misma fila (para el ancho de las etiquetas de abajo). */
export function separacionHorizontal(nodos: readonly Pick<DNode, 'x' | 'y'>[]): number {
  let min = Infinity;
  for (let i = 0; i < nodos.length; i++)
    for (let j = i + 1; j < nodos.length; j++) {
      const a = nodos[i]!;
      const b = nodos[j]!;
      if (Math.abs(a.y - b.y) < 30) min = Math.min(min, Math.abs(a.x - b.x) || Infinity);
    }
  return min;
}

const choca = (a: Caja, b: Caja) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Cajas posibles para la etiqueta de un nodo, en orden de preferencia: debajo, al costado con más sitio, arriba y en diagonal; de más ancha a menos. */
function opciones(cx: number, cy: number, r: number, h: number, centroX: number): { lado: Lado; caja: Caja }[] {
  const out: { lado: Lado; caja: Caja }[] = [];
  const anchos = [110, 92, 76, 62, 50, 42];
  for (const w of anchos) out.push({ lado: 'abajo', caja: { x0: cx - w / 2, x1: cx + w / 2, y0: cy + r + 2, y1: cy + r + 2 + h } });
  const lados: Lado[] = cx < centroX ? ['derecha', 'izquierda'] : ['izquierda', 'derecha'];
  // Primero todos los anchos del costado preferido y después el otro: así las etiquetas de una columna quedan del mismo lado.
  for (const lado of lados)
    for (const w of [130, ...anchos])
      out.push({ lado, caja: lado === 'derecha' ? { x0: cx + r + 5, x1: cx + r + 5 + w, y0: cy - h / 2, y1: cy + h / 2 } : { x0: cx - r - 5 - w, x1: cx - r - 5, y0: cy - h / 2, y1: cy + h / 2 } });
  for (const w of anchos) out.push({ lado: 'arriba', caja: { x0: cx - w / 2, x1: cx + w / 2, y0: cy - r - 2 - h, y1: cy - r - 2 } });
  // En diagonal: pegada a una esquina del icono (el nombre queda junto a él, abajo o arriba, corrido hacia un lado).
  for (const w of anchos)
    for (const lado of lados) {
      const x0 = lado === 'derecha' ? cx - r / 2 : cx + r / 2 - w;
      out.push({ lado: 'abajo', caja: { x0, x1: x0 + w, y0: cy + r + 2, y1: cy + r + 2 + h } });
      out.push({ lado: 'arriba', caja: { x0, x1: x0 + w, y0: cy - r - 2 - h, y1: cy - r - 2 } });
    }
  return out;
}

export function acomodar(input: {
  nodos: readonly Pick<DNode, 'id' | 'x' | 'y'>[];
  lienzo: { w: number; h: number };
  ancho: number;
  /** El alto máximo que puede ocupar (una parte de la pantalla). */
  altoMax: number;
  /** Alto de una línea de etiqueta y de una de estado, ya con la letra elegida. */
  linea: number;
  conEstado: boolean;
}): Acomodo {
  const { nodos, lienzo, ancho, altoMax, linea, conEstado } = input;
  // Un margen alrededor del lienzo para que las etiquetas de los bordes quepan.
  const margen = 6;
  const scale = Math.max(0.6, Math.min(1.5, (ancho - margen * 2) / lienzo.w, altoMax / lienzo.h));
  const dx = Math.max(margen, (ancho - lienzo.w * scale) / 2);
  const dy = 8;
  const alto = lienzo.h * scale + dy * 2;
  const gapY = separacionVertical(nodos) * scale;
  const gapX = separacionHorizontal(nodos) * scale;
  const hueco = Math.min(gapY, gapX);
  const nodo = Math.round(Math.max(24, Math.min(40, Number.isFinite(hueco) ? hueco * 0.5 : 40)));
  const r = nodo / 2;
  const iconos: Caja[] = nodos.map((n) => {
    const cx = dx + n.x * scale;
    const cy = dy + n.y * scale;
    return { x0: cx - r - 2, x1: cx + r + 2, y0: cy - r - 2, y1: cy + r + 2 };
  });
  const limite: Caja = { x0: 0, y0: 0, x1: ancho, y1: alto };
  const dentro = (c: Caja) => c.x0 >= limite.x0 && c.x1 <= limite.x1 && c.y0 >= limite.y0 - 2 && c.y1 <= limite.y1 + 2;
  const centros = nodos.map((n) => ({ cx: dx + n.x * scale, cy: dy + n.y * scale }));
  const alturas = [2, 1].map((lineas) => linea * lineas + (conEstado ? linea : 0));
  const sinIconos = (i: number, c: Caja) => dentro(c) && !iconos.some((o, j) => j !== i && choca(c, o));
  // Las cajas posibles de cada nodo que no tocan ningún icono: primero con el nombre en dos líneas, después en una.
  const posibles = nodos.map((_, i) =>
    ([2, 1] as const).flatMap((lineas) =>
      opciones(centros[i]!.cx, centros[i]!.cy, r, alturas[2 - lineas]!, ancho / 2)
        .filter((o) => sinIconos(i, o.caja))
        .map((o) => ({ ...o, lineas })),
    ),
  );
  // Búsqueda con vuelta atrás (pocos nodos): primero los que tienen menos sitio; cada uno toma la primera caja que no se monte
  // con las ya puestas. Con un tope de pasos, por si un diagrama no tiene arreglo.
  const orden = nodos.map((_, i) => i).sort((a, b) => posibles[a]!.length - posibles[b]!.length || a - b);
  const elegidas: ({ lado: Lado; caja: Caja; lineas: 1 | 2 } | null)[] = nodos.map(() => null);
  let pasos = 0;
  const buscar = (k: number): boolean => {
    if (k === orden.length) return true;
    const i = orden[k]!;
    for (const o of posibles[i]!) {
      if (++pasos > 40000) return false;
      if (elegidas.some((e) => e && choca(e.caja, o.caja))) continue;
      elegidas[i] = o;
      if (buscar(k + 1)) return true;
      elegidas[i] = null;
    }
    return false;
  };
  if (!buscar(0)) {
    // Sin arreglo perfecto: cada uno en orden, la caja que menos se monte; tocar el nodo muestra su nombre entero.
    elegidas.fill(null);
    for (const i of orden) {
      const { cx, cy } = centros[i]!;
      const ocupadas = [...iconos.filter((_, j) => j !== i), ...elegidas.filter((e): e is NonNullable<typeof e> => !!e).map((e) => e.caja)];
      const area = (c: Caja) => ocupadas.reduce((t, o) => t + Math.max(0, Math.min(c.x1, o.x1) - Math.max(c.x0, o.x0)) * Math.max(0, Math.min(c.y1, o.y1) - Math.max(c.y0, o.y0)), 0);
      const op = opciones(cx, cy, r, alturas[1]!, ancho / 2).filter((o) => dentro(o.caja)).sort((a, b) => area(a.caja) - area(b.caja))[0];
      elegidas[i] = op ? { ...op, lineas: 1 } : { lado: 'abajo', caja: { x0: cx - 31, x1: cx + 31, y0: cy + r + 2, y1: cy + r + 2 + alturas[1]! }, lineas: 1 };
    }
  }
  const etiquetas: Acomodo['etiquetas'] = {};
  nodos.forEach((n, i) => {
    etiquetas[n.id] = elegidas[i]!;
  });
  return { scale, dx, dy, ancho, alto, nodo, etiquetas };
}
