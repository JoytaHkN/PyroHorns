/**
 * Bloques visuales de la etapa 3 de los estilos de presentación (P119, aprobada el 2026-12-30 en P038):
 *
 * - ```grafico: barras o líneas desde «- etiqueta: número» o una tabla (una columna por serie).
 * - ```diagrama: flujo («A -> B: etiqueta») o árbol (lista con sangría), dibujado por capas de arriba abajo.
 * - ```linea-tiempo: «- cuándo: qué pasó».
 * - Mapa en las tarjetas: «coordenadas: lat, lon» dibuja el lugar sobre OpenStreetMap.
 *
 * Puro (sin React): lectura y geometría, para dibujarlos en el chat (SVG) y en el PDF de una respuesta con lo mismo.
 */

export const LENGUAJES_VISUALES = new Set(['grafico', 'gráfico', 'diagrama', 'linea-tiempo', 'línea-tiempo', 'cronologia', 'cronología']);

const limpio = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
const lineas = (texto: string) => texto.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
const CAMPO = /^\s*[-*•]?\s*\**([^:*|]{1,40}?)\**\s*:\s*(.+)$/;

/* ---------- Números ---------- */

/** «1.234,5», «1,234.5», «95,5», «US$ 120», «45 %» → número; null si no hay. Con solo «.» y tres cifras detrás, es de miles (es-CL). */
export function leerNumero(texto: string): number | null {
  const m = /-?\d[\d.,]*/.exec(texto.replace(/\s(?=\d{3}\b)/g, ''));
  if (!m) return null;
  let s = m[0];
  const coma = s.lastIndexOf(',');
  const punto = s.lastIndexOf('.');
  if (coma >= 0 && punto >= 0) {
    const decimal = coma > punto ? ',' : '.';
    s = s.split(decimal === ',' ? '.' : ',').join('').replace(decimal, '.');
  } else if (coma >= 0) {
    s = /,\d{1,2}$/.test(s) && s.split(',').length === 2 ? s.replace(',', '.') : s.split(',').join('');
  } else if (punto >= 0) {
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.split('.').join('');
  }
  const n = Number(s.replace(/[.,]$/, ''));
  return Number.isFinite(n) ? n : null;
}

/* ---------- Gráfico ---------- */

export interface Grafico {
  tipo: 'barras' | 'lineas';
  titulo?: string;
  unidad?: string;
  etiquetas: string[];
  series: { nombre: string; valores: number[] }[];
}

const MAX_PUNTOS = 24;
const MAX_SERIES = 4;

const celdas = (linea: string) => linea.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(limpio);

/** Lee un bloque ```grafico. Null si no hay al menos dos valores. */
export function leerGrafico(texto: string): Grafico | null {
  let tipo: Grafico['tipo'] = 'barras';
  let titulo: string | undefined;
  let unidad: string | undefined;
  const filas: string[][] = [];
  const etiquetas: string[] = [];
  const valores: number[] = [];
  for (const linea of lineas(texto)) {
    if (linea.trim().startsWith('|')) {
      if (!/^\s*\|?\s*:?-{2,}/.test(linea)) filas.push(celdas(linea));
      continue;
    }
    const c = CAMPO.exec(linea);
    if (!c) continue;
    const clave = limpio(c[1]!).toLowerCase();
    const valor = limpio(c[2]!);
    if (/^tipo$/.test(clave)) tipo = /l[ií]nea|evoluci|tendencia|line/i.test(valor) ? 'lineas' : 'barras';
    else if (/^t[ií]tulo$/.test(clave)) titulo = valor;
    else if (/^unidad(es)?$/.test(clave)) unidad = valor;
    else {
      const n = leerNumero(valor);
      if (n !== null && etiquetas.length < MAX_PUNTOS) {
        etiquetas.push(limpio(c[1]!));
        valores.push(n);
      }
    }
  }
  let g: Grafico | null = null;
  if (filas.length >= 3 && filas[0]!.length >= 2) {
    const cab = filas[0]!;
    const cuerpo = filas.slice(1, MAX_PUNTOS + 1);
    const series = cab
      .slice(1, MAX_SERIES + 1)
      .map((nombre, i) => ({ nombre, valores: cuerpo.map((f) => leerNumero(f[i + 1] ?? '') ?? 0) }))
      .filter((s) => s.valores.some((v) => v !== 0));
    if (series.length) g = { tipo, etiquetas: cuerpo.map((f) => f[0] ?? ''), series };
  } else if (valores.length >= 2) {
    g = { tipo, etiquetas, series: [{ nombre: titulo ?? '', valores }] };
  }
  if (!g) return null;
  return { ...g, ...(titulo ? { titulo } : {}), ...(unidad ? { unidad } : {}) };
}

/** «1.234,5» con dos decimales como mucho y «k»/«M» si es grande. */
export function numeroCorto(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M`;
  if (a >= 1e4) return `${(n / 1e3).toFixed(0)} k`;
  return Number.isInteger(n) ? n.toLocaleString('es-CL') : n.toFixed(a < 10 ? 2 : 1).replace('.', ',');
}

/** Hasta dónde llega el eje: un número redondo por encima del máximo (y por debajo del mínimo si hay negativos). */
export function escala(min: number, max: number): { desde: number; hasta: number; marcas: number[] } {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const rango = hi - lo || 1;
  const paso0 = rango / 4;
  const pot = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((p) => p >= paso0) ?? paso0;
  const desde = Math.floor(lo / paso) * paso;
  const hasta = Math.ceil(hi / paso) * paso;
  const marcas: number[] = [];
  for (let v = desde; v <= hasta + paso / 2; v += paso) marcas.push(Number(v.toPrecision(12)));
  return { desde, hasta, marcas };
}

export interface GeometriaGrafico {
  ancho: number;
  alto: number;
  /** Zona de dibujo (sin los ejes). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  marcas: { y: number; texto: string }[];
  etiquetas: { x: number; texto: string }[];
  barras: { x: number; y: number; w: number; h: number; serie: number; valor: number }[];
  lineas: { serie: number; puntos: [number, number][] }[];
}

/** Dónde va cada cosa del gráfico en un lienzo de `ancho` × `alto`. Las etiquetas de abajo se saltan si no caben. */
export function geometriaGrafico(g: Grafico, ancho: number, alto: number): GeometriaGrafico {
  const todos = g.series.flatMap((s) => s.valores);
  const { desde, hasta, marcas } = escala(Math.min(...todos), Math.max(...todos));
  const x0 = 44;
  const y0 = 8;
  const x1 = ancho - 8;
  const y1 = alto - 24;
  const yDe = (v: number) => y1 - ((v - desde) / (hasta - desde || 1)) * (y1 - y0);
  const n = g.etiquetas.length;
  const banda = (x1 - x0) / n;
  const cada = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((x1 - x0) / 46))));
  const etiquetas = g.etiquetas.map((texto, i) => ({ x: x0 + banda * (i + 0.5), texto })).filter((_, i) => i % cada === 0);
  const barras: GeometriaGrafico['barras'] = [];
  const lineas: GeometriaGrafico['lineas'] = [];
  if (g.tipo === 'barras') {
    const k = g.series.length;
    const w = Math.max(2, (banda * 0.72) / k);
    g.series.forEach((s, si) =>
      s.valores.forEach((valor, i) => {
        const x = x0 + banda * i + (banda - w * k) / 2 + w * si;
        const a = yDe(Math.max(0, valor));
        const b = yDe(Math.min(0, valor));
        barras.push({ x, y: a, w: w * 0.9, h: Math.max(1, b - a), serie: si, valor });
      }),
    );
  } else {
    g.series.forEach((s, si) => lineas.push({ serie: si, puntos: s.valores.map((v, i) => [x0 + banda * (i + 0.5), yDe(v)]) }));
  }
  return { ancho, alto, x0, y0, x1, y1, marcas: marcas.map((v) => ({ y: yDe(v), texto: numeroCorto(v) })), etiquetas, barras, lineas };
}

/* ---------- Diagrama ---------- */

export interface Diagrama {
  nodos: { id: number; texto: string; capa: number; orden: number }[];
  aristas: { de: number; a: number; etiqueta?: string }[];
  capas: number;
}

const MAX_NODOS = 24;
const FLECHA = /\s*(?:-+>|→|=>|⟶)\s*/;

/** Lee un bloque ```diagrama: flechas («A -> B: etiqueta», también «A -> B -> C») o un árbol con sangría («- Raíz», «  - Hijo»). */
export function leerDiagrama(texto: string): Diagrama | null {
  const nombres: string[] = [];
  const aristas: Diagrama['aristas'] = [];
  const id = (t: string): number | null => {
    const k = limpio(t).replace(/^[-*•]\s*/, '');
    if (!k) return null;
    let i = nombres.findIndex((n) => n.toLowerCase() === k.toLowerCase());
    if (i < 0) {
      if (nombres.length >= MAX_NODOS) return null;
      nombres.push(k);
      i = nombres.length - 1;
    }
    return i;
  };
  const todas = lineas(texto);
  if (todas.some((l) => FLECHA.test(l))) {
    for (const linea of todas) {
      if (!FLECHA.test(linea)) {
        id(linea);
        continue;
      }
      // La etiqueta va tras «:» al final («A -> B: pide datos»).
      const m = /^(.*?)(?:\s*:\s*([^:>→]+))?$/.exec(linea)!;
      const partes = m[1]!.split(FLECHA).map((p) => p.trim()).filter(Boolean);
      for (let i = 0; i + 1 < partes.length; i++) {
        const de = id(partes[i]!);
        const a = id(partes[i + 1]!);
        if (de === null || a === null || de === a) continue;
        const etiqueta = i + 2 === partes.length && m[2] ? limpio(m[2]) : undefined;
        aristas.push({ de, a, ...(etiqueta ? { etiqueta } : {}) });
      }
    }
  } else {
    const pila: { nivel: number; id: number }[] = [];
    for (const linea of todas) {
      const nivel = (/^\s*/.exec(linea)![0].replace(/\t/g, '  ').length);
      const n = id(linea);
      if (n === null) continue;
      while (pila.length && pila[pila.length - 1]!.nivel >= nivel) pila.pop();
      const padre = pila[pila.length - 1];
      if (padre) aristas.push({ de: padre.id, a: n });
      pila.push({ nivel, id: n });
    }
  }
  if (nombres.length < 2 || aristas.length === 0) return null;
  // Capas: la más larga desde una raíz (los ciclos no hacen crecer sin fin: como mucho tantas capas como nodos).
  const capa = nombres.map(() => 0);
  for (let vuelta = 0; vuelta < nombres.length; vuelta++) {
    let cambio = false;
    for (const e of aristas) {
      if (capa[e.a]! < capa[e.de]! + 1 && capa[e.de]! + 1 < nombres.length) {
        capa[e.a] = capa[e.de]! + 1;
        cambio = true;
      }
    }
    if (!cambio) break;
  }
  const usadas = [...new Set(capa)].sort((a, b) => a - b);
  const compacta = capa.map((c) => usadas.indexOf(c));
  const enCapa = new Map<number, number>();
  const nodos = nombres.map((texto, i) => {
    const c = compacta[i]!;
    const orden = enCapa.get(c) ?? 0;
    enCapa.set(c, orden + 1);
    return { id: i, texto, capa: c, orden };
  });
  return { nodos, aristas, capas: usadas.length };
}

export interface GeometriaDiagrama {
  ancho: number;
  alto: number;
  cajas: { id: number; x: number; y: number; w: number; h: number; texto: string }[];
  flechas: { x1: number; y1: number; x2: number; y2: number; etiqueta?: string }[];
}

export const CAJA_ALTO = 46;
const ENTRE_CAPAS = 34;

/** Dónde va cada caja (por capas, centradas) y cada flecha, para un ancho dado. */
export function geometriaDiagrama(d: Diagrama, ancho: number): GeometriaDiagrama {
  const porCapa = Array.from({ length: d.capas }, (_, c) => d.nodos.filter((n) => n.capa === c));
  const cajas: GeometriaDiagrama['cajas'] = [];
  porCapa.forEach((fila, c) => {
    const k = fila.length;
    const hueco = 8;
    const w = Math.max(56, Math.min(150, (ancho - hueco * (k - 1)) / k));
    const total = w * k + hueco * (k - 1);
    const inicio = Math.max(0, (ancho - total) / 2);
    fila.forEach((n, i) => cajas.push({ id: n.id, x: inicio + i * (w + hueco), y: c * (CAJA_ALTO + ENTRE_CAPAS), w, h: CAJA_ALTO, texto: n.texto }));
  });
  const caja = (id: number) => cajas.find((b) => b.id === id)!;
  const flechas = d.aristas.map((e) => {
    const a = caja(e.de);
    const b = caja(e.a);
    const baja = b.y > a.y;
    return {
      x1: a.x + a.w / 2,
      y1: baja ? a.y + a.h : a.y + a.h / 2,
      x2: b.x + b.w / 2,
      y2: baja ? b.y : b.y + b.h / 2,
      ...(e.etiqueta ? { etiqueta: e.etiqueta } : {}),
    };
  });
  const alto = d.capas * CAJA_ALTO + (d.capas - 1) * ENTRE_CAPAS;
  return { ancho: Math.max(ancho, ...cajas.map((b) => b.x + b.w)), alto, cajas, flechas };
}

/** P056: de dónde viene y adónde va un elemento del diagrama (para resaltarlo al tocarlo, como en las lecciones). */
export function conexionesDe(d: Diagrama, id: number): { entran: string[]; salen: string[]; aristas: number[] } {
  const texto = (n: number) => d.nodos[n]?.texto ?? '';
  const aristas: number[] = [];
  const entran: string[] = [];
  const salen: string[] = [];
  d.aristas.forEach((e, i) => {
    if (e.a === id) {
      aristas.push(i);
      entran.push(texto(e.de));
    }
    if (e.de === id) {
      aristas.push(i);
      salen.push(texto(e.a));
    }
  });
  return { entran, salen, aristas };
}

/**
 * P056: dónde va la etiqueta de una flecha (caja de `ancho` × `alto`): en el punto medio; si se monta sobre una caja, un poco más
 * arriba o más abajo en la misma línea; si no hay sitio libre, null (no se dibuja: la descripción accesible la sigue diciendo).
 */
export function sitioEtiqueta(
  f: { x1: number; y1: number; x2: number; y2: number },
  cajas: readonly { x: number; y: number; w: number; h: number }[],
  ancho: number,
  alto: number,
  ocupadas: readonly { x: number; y: number; w: number; h: number }[] = [],
): { x: number; y: number } | null {
  for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const cx = f.x1 + (f.x2 - f.x1) * t;
    const cy = f.y1 + (f.y2 - f.y1) * t;
    const r = { x: cx - ancho / 2, y: cy - alto / 2, w: ancho, h: alto };
    const choca = (b: { x: number; y: number; w: number; h: number }) => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y;
    if (!cajas.some(choca) && !ocupadas.some(choca)) return { x: r.x, y: r.y };
  }
  return null;
}

/* ---------- Línea de tiempo ---------- */

export interface Hito {
  cuando: string;
  que: string;
}

/** Lee un bloque ```linea-tiempo: «- 1969: Llegada a la Luna» o «1969 — Llegada a la Luna». */
export function leerLineaTiempo(texto: string): Hito[] | null {
  const out: Hito[] = [];
  for (const linea of lineas(texto)) {
    const sin = linea.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, '');
    const m = /^\**([^:—–]{1,40}?)\**\s*(?::|—|–|\s-\s)\s*(.+)$/.exec(sin);
    if (m) out.push({ cuando: limpio(m[1]!), que: limpio(m[2]!) });
    else if (out.length) out[out.length - 1]!.que += ` ${limpio(sin)}`;
    if (out.length >= 30) break;
  }
  return out.length >= 2 ? out : null;
}

/* ---------- Mapa ---------- */

/** «-33.4489, -70.6693» → lat y lon válidas, o null. */
export function leerCoordenadas(texto: string): { lat: number; lon: number } | null {
  const m = /(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)/.exec(texto);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export const ZOOM_MAPA = 16;

/**
 * Las 4 teselas de OpenStreetMap (2 × 2) que rodean el punto y dónde cae el punto en ese cuadro de 512 × 512, con el punto lejos
 * del borde.
 */
export function teselasMapa(lat: number, lon: number, z = ZOOM_MAPA): { teselas: { x: number; y: number; url: string; col: number; fila: number }[]; px: number; py: number } {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const x0 = Math.floor(x - 0.5);
  const y0 = Math.floor(y - 0.5);
  const teselas = [0, 1].flatMap((fila) =>
    [0, 1].map((col) => {
      const tx = (((x0 + col) % n) + n) % n;
      const ty = Math.min(n - 1, Math.max(0, y0 + fila));
      return { x: tx, y: ty, col, fila, url: `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png` };
    }),
  );
  return { teselas, px: (x - x0) * 256, py: (y - y0) * 256 };
}

export const enlaceMapa = (lat: number, lon: number, nombre: string): string => `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(nombre)})`;

/* ---------- Lo que se les pide a los modelos ---------- */

export const FORMATOS_VISUALES =
  '```grafico``` para cifras que se comparan o cambian en el tiempo («tipo: barras» o «tipo: líneas», «título: …», «unidad: …» y una línea «- etiqueta: número» por valor, o una tabla con una columna por serie; solo con cifras reales); ' +
  '```diagrama``` para procesos, flujos o estructuras («A -> B: lo que pasa», una relación por línea, o un árbol con «- » y sangría); ' +
  '```linea-tiempo``` para hechos en orden («- fecha: qué pasó»); ' +
  'en ```tarjetas```, «coordenadas: lat, lon» solo si las conoces con certeza (la app dibuja el mapa).';
