/**
 * P129: qué decirle al usuario cuando un agente de Debian termina mal, y cómo evitar que Android lo mate.
 *
 * Código 137 = 128 + 9 = SIGKILL. No es la sesión: es Android (límite de procesos «fantasma», 32 por app desde Android 12, o la
 * falta de memoria) cerrando a la fuerza el proceso que le toca. Antes la app respondía siempre «Comprueba que la cuenta tenga
 * sesión», que mandaba a buscar donde no era. Puro: sin nada nativo, para poder probarlo.
 */

/** Procesos que Android deja a una app antes de matar a la fuerza (Android 12 o más). */
export const LIMITE_PROCESOS = 32;
/** Desde aquí conviene limpiar antes de abrir otro agente. */
export const PELIGRO_PROCESOS = 24;

/** El proceso lo terminó una señal (9 = SIGKILL, 15 = SIGTERM), no falló por sí mismo. */
export const murioPorSenal = (code: number | undefined): boolean => code === 137 || code === 143 || code === -9 || code === 9 || code === -15;

const SESION = /not logged in|please run \/login|invalid api key|unauthor|401|403|oauth|token (has )?expired|sesi[oó]n|login required|authenticate/i;

/**
 * El aviso de un agente que se cerró con `code`. Con una señal, explica la causa real y cómo seguir; con otro código, solo nombra
 * la sesión si su propio mensaje de error la menciona (o si no dijo nada).
 */
export function mensajeDeSalida(nombre: string, code: number | undefined, error: string | undefined, cuenta = 'la cuenta elegida', reintentando = false): string {
  const detalle = (error ?? '').trim().replace(/\s+/g, ' ').slice(0, 300);
  if (murioPorSenal(code) && reintentando) {
    return `Android cerró ${nombre} a la fuerza (código ${code}): se quedó sin memoria o pasó el límite de procesos de la app. No es un problema de tu sesión. Lo reintento una vez, retomando su conversación.`;
  }
  if (murioPorSenal(code)) {
    return `Android cerró ${nombre} a la fuerza (código ${code}): se quedó sin memoria o pasó el límite de procesos de la app. No es un problema de tu sesión. Escribe «continúa» para retomarlo donde quedó; si se repite, cierra lo que no uses (Mi PC, servidores de modelos, otros proyectos) o quita el límite por ADB (Perfil → Segundo plano y diagnóstico).`;
  }
  if (detalle && SESION.test(detalle)) return `${nombre} se cerró (código ${code}). ${detalle} Revisa en Perfil → Inicio de sesión que ${cuenta} tenga sesión.`;
  if (detalle) return `${nombre} se cerró (código ${code}). ${detalle}`;
  return `${nombre} se cerró (código ${code}) sin decir por qué. Si se repite, mira en Perfil → Inicio de sesión que ${cuenta} tenga sesión y en Diagnóstico los procesos en marcha.`;
}

/** Cuenta los procesos de Debian y cuáles son. `ps -e` ya incluye a los que esperan ser recogidos (zombis). */
export const contarProcesosScript = (): string =>
  ['echo "N:$(ps -e --no-headers | wc -l)"', 'echo "Z:$(ps -e -o stat= | grep -c "^Z")"', 'echo "C:$(ps -e -o args= | grep -c "[c]hromium")"', 'echo "A:$(ps -e -o args= | grep -c "[c]laude -p")"'].join('\n');

export interface ConteoProcesos {
  total: number;
  zombis: number;
  chromium: number;
  claude: number;
}

export function leerConteoProcesos(out: string): ConteoProcesos | null {
  const n = (k: string) => {
    const m = new RegExp(`^${k}:(\\d+)\\s*$`, 'm').exec(out);
    return m ? Number(m[1]) : null;
  };
  const total = n('N');
  if (total === null) return null;
  return { total, zombis: n('Z') ?? 0, chromium: n('C') ?? 0, claude: n('A') ?? 0 };
}

export const enPeligro = (c: ConteoProcesos | null): boolean => !!c && c.total >= PELIGRO_PROCESOS;

/**
 * Cierra lo que sobra y nadie usa, sin tocar lo que trabaja:
 *  - Chromium sin cabeza (de una vista previa o una captura que quedó abierta) de más de 15 min, salvo que se esté grabando un video.
 *  - `claude -p` cuyo padre murió (PPID 1) y lleva más de 2 min: su entrada ya no existe, nadie le puede escribir.
 * Los servidores que la app lanzó a propósito (llama-server, opencode serve) NO se tocan.
 */
export const limpiarHuerfanosScript = (): string =>
  [
    'LISTA=""',
    'GRAB=$(pgrep -f "[g]rabar.mjs" | head -1)',
    'if [ -z "$GRAB" ]; then',
    '  for P in $(ps -eo pid=,ppid=,etimes=,args= | awk \'$2==1 && $3>900 && /chromium/ && /--headless/ {print $1}\'); do',
    '    pkill -TERM -P "$P" 2>/dev/null; kill -TERM "$P" 2>/dev/null; LISTA="$LISTA $P"; echo "CHROMIUM:$P"',
    '  done',
    'fi',
    'for P in $(ps -eo pid=,ppid=,etimes=,args= | awk \'$2==1 && $3>120 && /claude -p/ && !/awk/ {print $1}\'); do',
    '  kill -TERM "$P" 2>/dev/null; LISTA="$LISTA $P"; echo "CLAUDE:$P"',
    'done',
    'sleep 2',
    'for P in $LISTA; do kill -0 "$P" 2>/dev/null && kill -KILL "$P" 2>/dev/null; done',
    'echo "N:$(ps -e --no-headers | wc -l)"',
  ].join('\n');

export function leerLimpieza(out: string): { cerrados: number; quedan: number | null } {
  const cerrados = (out.match(/^(CHROMIUM|CLAUDE):\d+/gm) ?? []).length;
  const m = /^N:(\d+)\s*$/m.exec(out);
  return { cerrados, quedan: m ? Number(m[1]) : null };
}

// ---------------------------------------------------------------------------
// P131: quitar el límite por ADB (la solución de fondo) y reintentar tras una señal
// ---------------------------------------------------------------------------

/** Cómo se ve el medidor según cuántos procesos hay. */
export type NivelProcesos = 'bien' | 'atento' | 'peligro';
export const nivelDeProcesos = (total: number): NivelProcesos => (total >= 28 ? 'peligro' : total >= PELIGRO_PROCESOS - 4 ? 'atento' : 'bien');

/** Lo que el usuario escribe desde un computador con el teléfono conectado por USB o por «Depuración inalámbrica». Se pierde al reiniciar. */
export const GUIA_ADB: readonly { titulo: string; comando: string; para: string }[] = [
  { titulo: '1 · Desactivar el monitor de procesos fantasma', comando: 'adb shell settings put global settings_enable_monitor_phantom_procs false', para: 'Android 12L a 13' },
  { titulo: '2 · Subir el tope de procesos', comando: 'adb shell device_config put activity_manager max_phantom_processes 2147483647', para: 'Android 12 a 13' },
  { titulo: '3 · Que no se deshaga solo', comando: 'adb shell device_config set_sync_disabled_for_tests persistent', para: 'Android 12 a 13' },
  { titulo: '4 · Que el ahorro de batería no la cierre', comando: 'adb shell dumpsys deviceidle whitelist +io.github.joytahkn.pyrohorns', para: 'todas' },
  { titulo: 'Android 14 o más', comando: 'Ajustes → Opciones de desarrollador → «Deshabilitar restricciones de procesos secundarios»', para: 'Android 14+' },
  { titulo: 'Comprobar', comando: 'adb shell device_config get activity_manager max_phantom_processes', para: 'debe decir 2147483647' },
];

/**
 * ¿Se reintenta solo un turno que murió por una señal? Una sola vez por mensaje del usuario, y solo si Android lo mató (no si el
 * usuario lo detuvo ni si falló por sí mismo). `yaReintentado` es el mensaje del usuario al que ya se le reintentó.
 */
export function debeReintentar(o: { code: number | undefined; mensajeUsuario: string | null; yaReintentado: string | null; detenidoPorUsuario: boolean }): boolean {
  return murioPorSenal(o.code) && !o.detenidoPorUsuario && !!o.mensajeUsuario && o.yaReintentado !== o.mensajeUsuario;
}

/** Lo que se le manda a Claude Code al reintentar: retoma su propia conversación (la sesión va en la orden de arranque). */
export const TEXTO_REINTENTO = 'Android cortó tu proceso a mitad del trabajo. Retoma desde donde quedaste, sin repetir lo que ya hiciste (revisa el estado de los archivos con git status antes de seguir).';
