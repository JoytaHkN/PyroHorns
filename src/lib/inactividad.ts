/**
 * P108: cierre automático por inactividad y topes del trabajo en segundo plano. Lógica pura (sin React Native): la usan los Ajustes
 * y las pruebas, y el lado nativo (`PyroHornsIdle.kt` y `PyroHornsKeep` en `PyroHornsWorkService.kt`) la repite tal cual. Si se cambia aquí, cambiarla allá.
 */

/** Minutos sin nada en marcha, con la app en segundo plano, antes de cerrarla. 0 = nunca. */
export type AutoCloseMinutes = 0 | 15 | 20 | 30;

export const AUTO_CLOSE_DEFAULT: AutoCloseMinutes = 20;

export const AUTO_CLOSE_OPTIONS: { id: '15' | '20' | '30' | '0'; label: string }[] = [
  { id: '15', label: '15 min' },
  { id: '20', label: '20 min' },
  { id: '30', label: '30 min' },
  { id: '0', label: 'Nunca' },
];

/** Un valor guardado (o de una versión vieja) que no sea una de las opciones vuelve al de por defecto. */
export function normalizeAutoClose(value: unknown): AutoCloseMinutes {
  const n = typeof value === 'string' ? Number(value) : value;
  return n === 0 || n === 15 || n === 20 || n === 30 ? n : AUTO_CLOSE_DEFAULT;
}

/** Subtítulo del ajuste. */
export function autoCloseText(minutes: AutoCloseMinutes): string {
  return minutes === 0
    ? 'Nunca: la app solo se cierra si la cierras tú (o si Android la cierra).'
    : `Si queda ${minutes} min en segundo plano sin nada en marcha, se cierra sola.`;
}

/** Gracia antes de parar el servicio cuando se acaba el último trabajo: así una tarea encadenada no tiene que volver a arrancarlo. */
export const WORK_GRACE_MS = 15_000;
/** Tope de un trabajo con la CPU despierta que nunca avisó que terminó (si no trae uno propio). */
export const AWAKE_CAP_MS = 24 * 60 * 60_000;
/** El bloqueo de CPU se pide por tramos y se renueva mientras haya trabajo: si la app se congela, se suelta solo. */
export const WAKE_SLICE_MS = 30 * 60_000;
export const WAKE_RENEW_MS = 10 * 60_000;

/** Hasta cuándo vale un trabajo (en el reloj que no se detiene con la pantalla apagada); 0 = sin tope. */
export function holdDeadline(now: number, awake: boolean, maxMs = 0): number {
  if (maxMs > 0) return now + maxMs;
  return awake ? now + AWAKE_CAP_MS : 0;
}

export interface IdleState {
  minutes: number;
  /** Alguna pantalla de la app a la vista (también el orbe o la terminal flotante). */
  foreground: boolean;
  /** Hay algo en marcha (trabajos del aviso, servidores, terminal, LocalSend, transmisión). */
  busy: boolean;
  /** Cuándo pasó a segundo plano (0 = no ha pasado en esta sesión). */
  backgroundAt: number;
  /** Cuándo terminó lo último que estaba en marcha (0 = nada). */
  idleAt: number;
  now: number;
}

export type IdleDecision = { action: 'none' } | { action: 'wait'; at: number } | { action: 'close' };

/** El plazo cuenta desde lo último que pasó: salir de la app o que termine lo que estaba en marcha. */
export function decideIdle(s: IdleState): IdleDecision {
  if (s.minutes <= 0 || s.foreground || s.backgroundAt <= 0 || s.busy) return { action: 'none' };
  const at = Math.max(s.backgroundAt, s.idleAt) + s.minutes * 60_000;
  return s.now >= at ? { action: 'close' } : { action: 'wait', at };
}
