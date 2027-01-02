/**
 * Conversor de unidades (P075, etapa 1). Puro: sin React ni red, probado en `tests/conversor.test.ts`.
 * Cada magnitud lineal tiene un factor a su unidad base; temperatura, consumo de combustible y numeración
 * tienen su propia conversión. Divisas: `convertirDivisa` usa tasas guardadas con su fecha (ver `lib/divisas.ts`).
 */

export interface Unidad {
  id: string;
  nombre: string;
  /** Cuántas unidades base vale 1 de esta. */
  factor: number;
}

export interface Magnitud {
  id: string;
  nombre: string;
  icono: string;
  tipo: 'lineal' | 'temperatura' | 'combustible' | 'numeracion' | 'divisas';
  unidades: Unidad[];
  nota?: string;
}

const u = (id: string, nombre: string, factor: number): Unidad => ({ id, nombre, factor });

export const MAGNITUDES: Magnitud[] = [
  { id: 'longitud', nombre: 'Longitud', icono: '📏', tipo: 'lineal', unidades: [u('m', 'metro', 1), u('km', 'kilómetro', 1000), u('cm', 'centímetro', 0.01), u('mm', 'milímetro', 0.001), u('mi', 'milla', 1609.344), u('yd', 'yarda', 0.9144), u('ft', 'pie', 0.3048), u('in', 'pulgada', 0.0254), u('nmi', 'milla náutica', 1852)] },
  { id: 'area', nombre: 'Área', icono: '⬜', tipo: 'lineal', unidades: [u('m2', 'metro²', 1), u('km2', 'kilómetro²', 1e6), u('cm2', 'centímetro²', 1e-4), u('ha', 'hectárea', 1e4), u('acre', 'acre', 4046.8564224), u('ft2', 'pie²', 0.09290304), u('in2', 'pulgada²', 0.00064516), u('mi2', 'milla²', 2589988.110336)] },
  { id: 'volumen', nombre: 'Volumen', icono: '🧪', tipo: 'lineal', unidades: [u('l', 'litro', 1), u('ml', 'mililitro', 0.001), u('m3', 'metro³', 1000), u('galus', 'galón (EE. UU.)', 3.785411784), u('galuk', 'galón (Reino Unido)', 4.54609), u('qt', 'cuarto (EE. UU.)', 0.946352946), u('cup', 'taza (EE. UU.)', 0.2365882365), u('floz', 'onza líquida (EE. UU.)', 0.0295735295625), u('ft3', 'pie³', 28.316846592)] },
  { id: 'divisas', nombre: 'Divisas', icono: '💰', tipo: 'divisas', unidades: [], nota: 'Tasas guardadas; se actualizan con internet.' },
  { id: 'tiempo', nombre: 'Tiempo', icono: '🕐', tipo: 'lineal', unidades: [u('s', 'segundo', 1), u('ms', 'milisegundo', 0.001), u('min', 'minuto', 60), u('h', 'hora', 3600), u('d', 'día', 86400), u('sem', 'semana', 604800), u('a', 'año (365,25 días)', 31557600)] },
  { id: 'temperatura', nombre: 'Temperatura', icono: '🌡️', tipo: 'temperatura', unidades: [u('c', '°C', 1), u('f', '°F', 1), u('k', 'K', 1)] },
  { id: 'velocidad', nombre: 'Velocidad', icono: '🚀', tipo: 'lineal', unidades: [u('ms', 'm/s', 1), u('kmh', 'km/h', 1 / 3.6), u('mph', 'mph', 0.44704), u('kn', 'nudo', 1852 / 3600), u('fts', 'pie/s', 0.3048)] },
  { id: 'masa', nombre: 'Masa', icono: '⚖️', tipo: 'lineal', unidades: [u('kg', 'kilogramo', 1), u('g', 'gramo', 0.001), u('mg', 'miligramo', 1e-6), u('t', 'tonelada', 1000), u('lb', 'libra', 0.45359237), u('oz', 'onza', 0.028349523125), u('st', 'stone', 6.35029318)] },
  { id: 'fuerza', nombre: 'Fuerza', icono: '💪', tipo: 'lineal', unidades: [u('n', 'newton', 1), u('kn', 'kilonewton', 1000), u('kgf', 'kilogramo-fuerza', 9.80665), u('lbf', 'libra-fuerza', 4.4482216152605), u('dyn', 'dina', 1e-5)] },
  { id: 'combustible', nombre: 'Consumo de combustible', icono: '⛽', tipo: 'combustible', unidades: [u('kml', 'km/L', 1), u('l100', 'L/100 km', 1), u('mpgus', 'mpg (EE. UU.)', 1), u('mpguk', 'mpg (Reino Unido)', 1)] },
  { id: 'numeracion', nombre: 'Sistemas de numeración', icono: '🔢', tipo: 'numeracion', unidades: [u('2', 'binario', 2), u('8', 'octal', 8), u('10', 'decimal', 10), u('16', 'hexadecimal', 16)] },
  { id: 'presion', nombre: 'Presión', icono: '🎚️', tipo: 'lineal', unidades: [u('pa', 'pascal', 1), u('kpa', 'kilopascal', 1000), u('bar', 'bar', 1e5), u('atm', 'atmósfera', 101325), u('psi', 'psi', 6894.757293168), u('mmhg', 'mmHg', 133.322387415)] },
  { id: 'energia', nombre: 'Energía', icono: '🔋', tipo: 'lineal', unidades: [u('j', 'joule', 1), u('kj', 'kilojoule', 1000), u('cal', 'caloría', 4.184), u('kcal', 'kilocaloría', 4184), u('wh', 'vatio-hora', 3600), u('kwh', 'kilovatio-hora', 3.6e6), u('btu', 'BTU', 1055.05585262)] },
  { id: 'potencia', nombre: 'Potencia', icono: '⚡', tipo: 'lineal', unidades: [u('w', 'vatio', 1), u('kw', 'kilovatio', 1000), u('hp', 'caballo de fuerza (hp)', 745.69987158227), u('cv', 'caballo de vapor (CV)', 735.49875), u('btuh', 'BTU/h', 0.29307107)] },
  { id: 'densidad', nombre: 'Densidad', icono: '⚫', tipo: 'lineal', unidades: [u('kgm3', 'kg/m³', 1), u('gcm3', 'g/cm³', 1000), u('gl', 'g/L', 1), u('lbft3', 'lb/pie³', 16.01846337396), u('lbgal', 'lb/galón (EE. UU.)', 119.826427317)] },
  { id: 'angulos', nombre: 'Ángulos', icono: '📐', tipo: 'lineal', unidades: [u('deg', 'grado', 1), u('rad', 'radián', 180 / Math.PI), u('grad', 'gradián', 0.9), u('turn', 'vuelta', 360), u('arcmin', 'minuto de arco', 1 / 60)] },
  { id: 'digital', nombre: 'Sistema digital', icono: '💾', tipo: 'lineal', unidades: [u('bit', 'bit', 1 / 8), u('b', 'byte', 1), u('kb', 'kilobyte (1000)', 1e3), u('mb', 'megabyte (1000²)', 1e6), u('gb', 'gigabyte (1000³)', 1e9), u('tb', 'terabyte (1000⁴)', 1e12), u('kib', 'kibibyte (1024)', 1024), u('mib', 'mebibyte (1024²)', 1048576), u('gib', 'gibibyte (1024³)', 1073741824), u('tib', 'tebibyte (1024⁴)', 1099511627776)] },
  { id: 'prefijos', nombre: 'Prefijos SI', icono: '🔟', tipo: 'lineal', unidades: [u('T', 'tera (10¹²)', 1e12), u('G', 'giga (10⁹)', 1e9), u('M', 'mega (10⁶)', 1e6), u('k', 'kilo (10³)', 1e3), u('1', 'unidad (10⁰)', 1), u('m', 'mili (10⁻³)', 1e-3), u('u', 'micro (10⁻⁶)', 1e-6), u('n', 'nano (10⁻⁹)', 1e-9), u('p', 'pico (10⁻¹²)', 1e-12)] },
  { id: 'torque', nombre: 'Torque', icono: '🔧', tipo: 'lineal', unidades: [u('nm', 'newton-metro', 1), u('kgfm', 'kgf·m', 9.80665), u('lbfft', 'lbf·pie', 1.3558179483314), u('lbfin', 'lbf·pulgada', 0.1129848290276)] },
];

export function magnitud(id: string): Magnitud | undefined {
  return MAGNITUDES.find((m) => m.id === id);
}

function aCelsius(v: number, de: string): number {
  return de === 'f' ? ((v - 32) * 5) / 9 : de === 'k' ? v - 273.15 : v;
}
function deCelsius(c: number, a: string): number {
  return a === 'f' ? (c * 9) / 5 + 32 : a === 'k' ? c + 273.15 : c;
}

/** Consumo: todo pasa por litros por 100 km (mayor = peor; km/L y mpg son el inverso). */
const L100_MPG_US = 235.214583333;
const L100_MPG_UK = 282.480936331;
function aL100(v: number, de: string): number {
  if (v === 0) return Infinity;
  return de === 'l100' ? v : de === 'kml' ? 100 / v : de === 'mpgus' ? L100_MPG_US / v : L100_MPG_UK / v;
}
function deL100(l: number, a: string): number {
  if (a === 'l100') return l;
  if (l === 0) return Infinity;
  return a === 'kml' ? 100 / l : a === 'mpgus' ? L100_MPG_US / l : L100_MPG_UK / l;
}

/** Conversión numérica entre dos unidades de una magnitud (no sirve para numeración ni divisas). */
export function convertir(mag: Magnitud, valor: number, de: string, a: string): number {
  if (mag.tipo === 'temperatura') return deCelsius(aCelsius(valor, de), a);
  if (mag.tipo === 'combustible') return deL100(aL100(valor, de), a);
  const ud = mag.unidades.find((x) => x.id === de);
  const ua = mag.unidades.find((x) => x.id === a);
  if (!ud || !ua) return NaN;
  return (valor * ud.factor) / ua.factor;
}

/** Numeración: texto en base `de` → texto en base `a` (enteros, sin límite de tamaño). Devuelve '' si el texto no es válido. */
export function convertirBase(texto: string, de: number, a: number): string {
  const t = texto.trim().toLowerCase().replace(/[\s_]/g, '');
  if (!t) return '';
  const neg = t.startsWith('-');
  const cuerpo = neg ? t.slice(1) : t;
  if (!cuerpo) return '';
  const digitos = '0123456789abcdef';
  let n = 0n;
  const base = BigInt(de);
  for (const ch of cuerpo) {
    const d = digitos.indexOf(ch);
    if (d < 0 || d >= de) return '';
    n = n * base + BigInt(d);
  }
  const s = n.toString(a).toUpperCase();
  return neg && n !== 0n ? `-${s}` : s;
}

/** Divisas: `tasas` son unidades de cada moneda por 1 de la moneda base (la API da USD = 1). */
export function convertirDivisa(tasas: Record<string, number>, valor: number, de: string, a: string): number {
  const td = tasas[de];
  const ta = tasas[a];
  if (!td || !ta) return NaN;
  return (valor / td) * ta;
}

/** Formato legible en español: hasta 8 cifras significativas, sin notación científica salvo extremos. */
export function formatearNumero(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-9) {
    // P116: «1,000000e+27» se lee mal; se escribe como «1 × 10²⁷» (mantisa con hasta 6 decimales, sin ceros de sobra).
    const [m, e] = n.toExponential(6).split('e') as [string, string];
    const sup = String(Number(e)).replace(/[-0-9]/g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]!);
    return `${Number(m).toLocaleString('es', { maximumFractionDigits: 6 })} × 10${sup}`;
  }
  const redondeado = Number(n.toPrecision(8));
  return redondeado.toLocaleString('es', { maximumFractionDigits: 12, useGrouping: abs >= 10000 });
}

/** Lee un número escrito con coma o punto decimal. NaN si no es válido. */
export function leerNumero(texto: string): number {
  const t = texto.trim().replace(/\s/g, '').replace(',', '.');
  if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return NaN;
  return Number(t);
}
