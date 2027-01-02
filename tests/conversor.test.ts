import { convertir, convertirBase, convertirDivisa, formatearNumero, leerNumero, magnitud, MAGNITUDES } from '@/lib/conversor';
import { estaVigente, leerRespuesta, actualizarTasas, tasasGuardadas } from '@/lib/divisas';
import { check, done } from './helpers';

const cerca = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const c = (m: string, v: number, de: string, a: string) => convertir(magnitud(m)!, v, de, a);

check(cerca(c('longitud', 1, 'mi', 'km'), 1.609344), '1 milla = 1,609344 km');
check(cerca(c('longitud', 12, 'in', 'ft'), 1), '12 pulgadas = 1 pie');
check(cerca(c('masa', 1, 'kg', 'lb'), 2.2046226218, 1e-8), '1 kg = 2,2046 lb');
check(cerca(c('temperatura', 100, 'c', 'f'), 212) && cerca(c('temperatura', 32, 'f', 'c'), 0) && cerca(c('temperatura', 0, 'c', 'k'), 273.15), 'temperatura °C/°F/K');
check(cerca(c('temperatura', -40, 'c', 'f'), -40), '−40 °C = −40 °F');
check(cerca(c('velocidad', 36, 'kmh', 'ms'), 10), '36 km/h = 10 m/s');
check(cerca(c('combustible', 10, 'kml', 'l100'), 10) && cerca(c('combustible', 5, 'l100', 'kml'), 20), 'consumo km/L ↔ L/100 km');
check(cerca(c('combustible', 30, 'mpgus', 'l100'), 7.8405, 1e-4), '30 mpg (EE. UU.) ≈ 7,84 L/100 km');
check(cerca(c('digital', 1, 'gib', 'mib'), 1024) && cerca(c('digital', 1, 'gb', 'mb'), 1000) && cerca(c('digital', 8, 'bit', 'b'), 1), 'digital: 1024 y 1000');
check(cerca(c('angulos', 180, 'deg', 'rad'), Math.PI), '180° = π rad');
check(cerca(c('presion', 1, 'atm', 'psi'), 14.6959, 1e-4), '1 atm ≈ 14,696 psi');
check(cerca(c('potencia', 1, 'hp', 'w'), 745.69987, 1e-6), '1 hp ≈ 745,7 W');
check(cerca(c('prefijos', 1, 'k', 'm'), 1e6), '1 kilo = 1 000 000 mili');
check(cerca(c('tiempo', 1, 'a', 'd'), 365.25), '1 año = 365,25 días');

// Todas las magnitudes lineales: ida y vuelta, e identidad
let ida = true;
for (const m of MAGNITUDES) {
  if (m.tipo === 'divisas' || m.tipo === 'numeracion') continue;
  for (const x of m.unidades) {
    for (const y of m.unidades) {
      const v = convertir(m, 7.5, x.id, y.id);
      const w = convertir(m, v, y.id, x.id);
      if (!cerca(w, 7.5, 1e-9)) { console.error('  ida y vuelta falla', m.id, x.id, y.id); ida = false; }
    }
  }
}
check(ida, 'ida y vuelta exacta en todas las magnitudes');
check(MAGNITUDES.length === 19 && new Set(MAGNITUDES.map((m) => m.id)).size === 19, '19 magnitudes sin repetir');
check(MAGNITUDES.every((m) => m.tipo === 'divisas' || new Set(m.unidades.map((u) => u.id)).size === m.unidades.length), 'unidades sin ids repetidos');

check(convertirBase('255', 10, 2) === '11111111' && convertirBase('255', 10, 16) === 'FF' && convertirBase('ff', 16, 10) === '255', 'numeración 255 ↔ FF ↔ 11111111');
check(convertirBase('2', 2, 10) === '' && convertirBase('', 10, 2) === '' && convertirBase('-8', 10, 8) === '-10', 'numeración: inválidos y negativos');
check(convertirBase('FFFFFFFFFFFFFFFFFFFF', 16, 10) === '1208925819614629174706175', 'numeración: enteros enormes');

check(leerNumero('1,5') === 1.5 && leerNumero(' 2.25 ') === 2.25 && Number.isNaN(leerNumero('abc')) && Number.isNaN(leerNumero('')), 'leerNumero');
check(formatearNumero(0) === '0' && formatearNumero(NaN) === '—' && formatearNumero(1.5) === '1,5', 'formatearNumero básico');
check(!formatearNumero(1 / 3).includes('e') && formatearNumero(1e20).includes('× 10²⁰') && !formatearNumero(1e20).includes('e'), 'formatearNumero: notación legible «× 10²⁰» solo en extremos (P116)');
check(formatearNumero(2.5e-12) === '2,5 × 10⁻¹²', 'formatearNumero: exponente negativo');

// Divisas
const tasas = { USD: 1, EUR: 0.5, CLP: 1000 };
check(cerca(convertirDivisa(tasas, 2, 'EUR', 'CLP'), 4000) && Number.isNaN(convertirDivisa(tasas, 1, 'XXX', 'USD')), 'divisas con tasas');
const rates: Record<string, number> = { USD: 1 };
for (const k of 'ABCDEFGHIJK') rates[`E${k}Z`] = 2;
const ok = leerRespuesta({ result: 'success', rates }, 1000);
check(!!ok && ok.bajadas === 1000, 'leerRespuesta acepta lo válido');
check(leerRespuesta({ result: 'error' }, 1) === null && leerRespuesta({ result: 'success', rates: { USD: 1 } }, 1) === null && leerRespuesta(null, 1) === null, 'leerRespuesta rechaza lo inválido');
check(estaVigente(ok, 1000 + 3600_000) && !estaVigente(ok, 1000 + 13 * 3600_000) && !estaVigente(null, 1), 'vigencia de 12 h');
const bajada = await actualizarTasas(5000, async () => ({ ok: true, json: async () => ({ result: 'success', rates }) }));
check(!!bajada && (await tasasGuardadas())?.bajadas === 5000, 'actualizarTasas guarda con su fecha');
const fallo = await actualizarTasas(9000, async () => { throw new Error('sin red'); });
check(fallo === null && (await tasasGuardadas())?.bajadas === 5000, 'sin internet: lo guardado no se toca');
done();
