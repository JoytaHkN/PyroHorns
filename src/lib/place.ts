/**
 * Ubicación aproximada (P55-B, elegido el 2026-12-01): solo cuando el usuario pregunta por dónde está o qué hay cerca.
 * Se pide el permiso en ese momento, se usa para esa respuesta y no se guarda ni sale del teléfono.
 */
import { Platform } from 'react-native';
import { coarsePlace, requestLocationPermission } from '@pyrohorns/llama';
import { asksPlace } from './place-ask';


/** Texto de ubicación para esa respuesta, o null si no se pregunta, no hay permiso o no hay posición. */
export async function placeFor(question: string): Promise<string | null> {
  if (Platform.OS !== 'android' || !asksPlace(question)) return null;
  try {
    if (!(await requestLocationPermission())) return 'El usuario no dio permiso de ubicación: dilo si lo preguntan, sin inventar un lugar.';
    const raw = await coarsePlace();
    if (!raw) return 'No hay una posición reciente del teléfono: dilo si lo preguntan, sin inventar un lugar.';
    const fix = JSON.parse(raw) as { lat: number; lon: number; minutes: number };
    return `Ubicación aproximada del teléfono ahora (lat ${fix.lat}, lon ${fix.lon}, hace ${fix.minutes} min; unos 1 km). Solo para esta respuesta. No tienes un mapa: si preguntan qué hay cerca, dilo.`;
  } catch {
    return null;
  }
}
