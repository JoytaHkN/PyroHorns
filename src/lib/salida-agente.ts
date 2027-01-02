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
export function mensajeDeSalida(nombre: string, code: number | undefined, error: string | undefined, cuenta = 'la cuenta elegida'): string {
  const detalle = (error ?? '').trim().replace(/\s+/g, ' ').slice(0, 300);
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
