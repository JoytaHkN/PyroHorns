/**
 * Palabra de activación «Hola Pyro» (fase 2b; apagada por defecto). Escucha en tramos cortos con el reconocedor de voz del
 * teléfono (sin nube); cuando oye la frase abre el orbe. Solo corre mientras la app NO está a la vista (con ella abierta el
 * micrófono es del chat). Un servicio en primer plano con aviso permanente mantiene vivo el micrófono (`PyroHornsWake.kt`).
 */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Cómo suele oír el reconocedor «Pyro»: el nombre no es una palabra del español. */
const NAME = '(?:pyro|piro|pairo|payro|pirro|pairo|paiko|piero|hiro|pilo)';

/** «Hola Pyro», «oye pyro», «hey pyro», con ruido alrededor. No sirve «Hola Celia»: esa frase es del sistema. */
export function isWakePhrase(text: string): boolean {
  return new RegExp(`\\b(?:hola|oye|ey|hey|ok|okey)\\s+${NAME}\\b`).test(fold(text));
}

export interface WakeDeps {
  /** Escucha un tramo corto y devuelve lo oído («» si no hubo voz). */
  listen(): Promise<string>;
  /** Se oyó la palabra: abre el orbe. */
  onWake(): void;
  /** ¿Se debe seguir escuchando? (interruptor encendido, app fuera de pantalla, servicio pedido). */
  active(): boolean;
  /** Espera entre tramos cuando algo falla o no se debe escuchar. */
  pause(ms: number): Promise<void>;
}

export interface WakeStats {
  tramos: number;
  activaciones: number;
}

/** Bucle de escucha. Termina cuando `active()` da falso; un error no lo mata, solo espera. */
export async function runWakeLoop(deps: WakeDeps, stats: WakeStats = { tramos: 0, activaciones: 0 }): Promise<WakeStats> {
  while (deps.active()) {
    try {
      const heard = await deps.listen();
      stats.tramos++;
      if (heard && isWakePhrase(heard)) {
        stats.activaciones++;
        deps.onWake();
        // Tras abrir el orbe, el micrófono es suyo: se deja un margen largo antes de volver a escuchar.
        await deps.pause(20_000);
      }
    } catch {
      await deps.pause(5_000);
    }
  }
  return stats;
}
