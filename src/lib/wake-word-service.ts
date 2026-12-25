/** Conecta la palabra de activación con el teléfono: micrófono, servicio en primer plano y estado de la app. */
import { listenOnce, readDeviceStatus, requestMicrophonePermission } from '@pyrohorns/llama';
import { openOrb, wakeStart, wakeStop, wakeWanted } from '@pyrohorns/llama/src/wake';
import { AppState, Platform } from 'react-native';
import { isHot, parseDeviceStatus } from './bench';
import { diag } from './diag-log';
import { dictationPath } from './voice/model';
import { runWakeLoop } from './wake-word';

let running = false;
let pausedByHeat = false;
/** Espera entre comprobaciones mientras el equipo está caliente. */
const HOT_WAIT_MS = 15_000;

/** Tramo corto: cuatro segundos de voz como mucho, cierra con 0,7 s de silencio. */
const listenShort = async (): Promise<string> => {
  // Con la app a la vista (o el orbe abierto) el micrófono es del chat: se espera sin escuchar.
  if (AppState.currentState === 'active') {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return '';
  }
  // Con el equipo caliente no se transcribe: seguir escuchando lo calentaría más. Se vuelve a mirar en unos segundos.
  if (isHot(parseDeviceStatus(readDeviceStatus()))) {
    if (!pausedByHeat) diag('palabra', 'pausa_por_calor');
    pausedByHeat = true;
    await new Promise((resolve) => setTimeout(resolve, HOT_WAIT_MS));
    return '';
  }
  pausedByHeat = false;
  return listenOnce(dictationPath(), 2, 4, 0.7, 'Hola Pyro');
};

/** Enciende la escucha. Devuelve un motivo en palabras si no pudo. Debe llamarse con la app a la vista (regla de Android). */
export async function startWakeWord(): Promise<string | null> {
  if (Platform.OS !== 'android') return 'Solo en Android.';
  if (!(await requestMicrophonePermission())) return 'Sin permiso de micrófono: concédelo en los ajustes del teléfono.';
  if (!wakeStart()) return 'Android no dejó arrancar la escucha. Ábrela con PyroHorns a la vista.';
  if (running) return null;
  running = true;
  diag('palabra', 'inicio');
  void runWakeLoop({
    listen: listenShort,
    onWake: () => {
      diag('palabra', 'oida', { orbe: openOrb() });
    },
    // Si se apagó desde el aviso del servicio, termina.
    active: () => wakeWanted(),
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }).finally(() => {
    running = false;
    diag('palabra', 'fin');
  });
  return null;
}

export function stopWakeWord(): void {
  wakeStop();
}
