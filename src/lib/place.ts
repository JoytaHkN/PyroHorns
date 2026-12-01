/**
 * Ubicación aproximada (P55-B, elegido el 2026-12-01): solo cuando el usuario pregunta por dónde está o qué hay cerca.
 * Se pide el permiso en ese momento, se usa para esa respuesta y no se guarda ni sale del teléfono.
 */
import { Platform } from 'react-native';
import { coarsePlace, nearestPlaces, requestLocationPermission } from '@pyrohorns/llama';
import { placeAnswer, placeSentence, type NearPlace } from './place-text';
import { asksPlace, asksWhereAmI } from './place-ask';
import { diag } from './diag-log';
import { errorSummary } from './log';

type Located = { near: NearPlace[]; minutes: number } | { problem: 'permiso' | 'posicion' };

async function locate(): Promise<Located> {
  if (!(await requestLocationPermission())) return { problem: 'permiso' };
  const raw = await coarsePlace();
  if (!raw) return { problem: 'posicion' };
  const fix = JSON.parse(raw) as { lat: number; lon: number; minutes: number };
  // Las localidades se buscan en el propio teléfono (sin internet).
  let near: NearPlace[] = [];
  try {
    near = JSON.parse(await nearestPlaces(fix.lat, fix.lon, 2)) as NearPlace[];
  } catch (e) {
    diag('ubicacion', 'localidades_fallo', { error: errorSummary(e) }); // sin la posición (S9)
  }
  return { near, minutes: fix.minutes };
}

const PROBLEMS = {
  permiso: 'No tengo permiso para ver la ubicación del teléfono.',
  posicion: 'El teléfono no tiene una posición reciente. Activa la ubicación y vuelve a preguntar.',
};

/** «¿Dónde estoy?»: lo contesta la app, sin el modelo. Null si la pregunta es otra. */
export async function whereAmI(question: string): Promise<string | null> {
  if (Platform.OS !== 'android' || !asksWhereAmI(question)) return null;
  try {
    const found = await locate();
    return 'problem' in found ? PROBLEMS[found.problem] : placeAnswer(found.near, found.minutes);
  } catch (e) {
    diag('ubicacion', 'fallo', { error: errorSummary(e) });
    return 'No pude leer la ubicación del teléfono.';
  }
}

/** Para otras preguntas sobre el lugar: lo que se le cuenta al modelo, o null si no se pregunta. */
export async function placeFor(question: string): Promise<string | null> {
  if (Platform.OS !== 'android' || !asksPlace(question)) return null;
  try {
    const found = await locate();
    return 'problem' in found ? `${PROBLEMS[found.problem]} No inventes un lugar.` : placeSentence(found.near, found.minutes);
  } catch (e) {
    diag('ubicacion', 'fallo', { error: errorSummary(e) });
    return null;
  }
}
