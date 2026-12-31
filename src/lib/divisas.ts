/**
 * Tasas de cambio para el conversor (P075). Se guardan con su fecha y se actualizan al abrir la pantalla si
 * pasaron más de 12 h y hay internet. Fuente: open.er-api.com (Exchange Rate API, sin clave; exige mostrar su atribución).
 * Nunca se inventan tasas: sin internet y sin nada guardado, el conversor lo dice.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const TASAS_URL = 'https://open.er-api.com/v6/latest/USD';
export const TASAS_KEY = 'pyrohorns-divisas';
export const TASAS_ATRIBUCION = 'Tasas de Exchange Rate API (exchangerate-api.com)';
const VIGENCIA_MS = 12 * 60 * 60 * 1000;

export interface TasasGuardadas {
  /** Monedas por 1 USD. */
  tasas: Record<string, number>;
  /** Cuándo se bajaron (ms). */
  bajadas: number;
}

/** Valida y limpia la respuesta de la API. null si no trae tasas usables. */
export function leerRespuesta(json: unknown, ahora: number): TasasGuardadas | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as { result?: unknown; rates?: unknown };
  if (j.result !== 'success' || !j.rates || typeof j.rates !== 'object') return null;
  const tasas: Record<string, number> = {};
  for (const [k, v] of Object.entries(j.rates as Record<string, unknown>)) {
    if (/^[A-Z]{3}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) tasas[k] = v;
  }
  return Object.keys(tasas).length >= 10 && tasas.USD ? { tasas, bajadas: ahora } : null;
}

export function estaVigente(t: TasasGuardadas | null, ahora: number): boolean {
  return !!t && ahora - t.bajadas < VIGENCIA_MS && ahora >= t.bajadas;
}

export async function tasasGuardadas(): Promise<TasasGuardadas | null> {
  try {
    const raw = await AsyncStorage.getItem(TASAS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as TasasGuardadas;
    return v && typeof v.bajadas === 'number' && v.tasas && typeof v.tasas === 'object' ? v : null;
  } catch {
    return null;
  }
}

/** Baja las tasas y las guarda. null si no hay internet o la respuesta no sirve (lo guardado no se toca). */
export async function actualizarTasas(
  ahora: number,
  buscar: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }> = (url) => fetch(url),
): Promise<TasasGuardadas | null> {
  try {
    const r = await buscar(TASAS_URL);
    if (!r.ok) return null;
    const t = leerRespuesta(await r.json(), ahora);
    if (!t) return null;
    await AsyncStorage.setItem(TASAS_KEY, JSON.stringify(t));
    return t;
  } catch {
    return null;
  }
}

/** Fecha legible de las tasas guardadas, p. ej. «31/12/2026 14:05». */
export function fechaTasas(t: TasasGuardadas): string {
  const d = new Date(t.bajadas);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
