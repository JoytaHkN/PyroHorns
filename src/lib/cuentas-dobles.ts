/**
 * Dos cuentas por agente (spec 002): «Cuenta 1» y «Cuenta 2», independientes entre sí. Puro.
 *
 * - La Cuenta 1 (id interno `app`) vive donde ha vivido siempre (`/root/.claude`, `/root/.codex`, `/root/.local/share/opencode`,
 *   `/root/.gemini` y la llave de OpenRouter en el almacén cifrado), así que las sesiones que ya había siguen siendo suyas.
 * - La Cuenta 2 (id interno `terminal`, por su origen) vive en su propia carpeta (`TERMINAL_BASE/<servicio>`). Las órdenes la eligen con
 *   una variable de entorno delante. Iniciar, usar o cerrar una cuenta no toca los archivos de la otra.
 * - El Taller y el chat general usan la cuenta elegida al escoger el agente (`cuentaDe`, por defecto la 1); la terminal interactiva, la
 *   elegida para ella (`cuentaTerminalDe`, por defecto la 2): unas funciones de bash (solo en shells interactivas) hacen que `claude`,
 *   `codex`, `opencode` y `agy` usen la Cuenta 2 sin escribir nada más; con la Cuenta 1, el programa se llama tal cual.
 *
 * Los ids `app` y `terminal` se quedan como están (son los valores guardados y las carpetas): solo cambia lo que se ve.
 */

export type Slot = 'app' | 'terminal';
export type DualService = 'claude' | 'codex' | 'opencode' | 'openrouter' | 'antigravity';

export const SLOTS: Slot[] = ['app', 'terminal'];
export const DUAL_SERVICES: DualService[] = ['claude', 'codex', 'opencode', 'openrouter', 'antigravity'];
export const SLOT_LABEL: Record<Slot, string> = { app: 'Cuenta 1', terminal: 'Cuenta 2' };
/** La otra cuenta del mismo agente. */
export const otraCuenta = (slot: Slot): Slot => (slot === 'app' ? 'terminal' : 'app');
/** Nombre de cada servicio en los avisos. */
export const DUAL_NAME: Record<DualService, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', openrouter: 'OpenRouter', antigravity: 'Antigravity' };
/**
 * Clave de cupo de una cuenta (lo que se anota agotado en el SMO): la Cuenta 1 conserva la de siempre (`anthropic`, `codex`…), así lo ya
 * anotado sigue valiendo; la Cuenta 2 tiene la suya, para que agotar una no deje a la otra sin trabajo.
 */
export const cupoKey = (base: string, slot: Slot): string => (slot === 'app' ? base : `${base}:cuenta2`);

/** Carpeta de las cuentas de la terminal dentro del Debian de la app. */
export const TERMINAL_BASE = '/root/.pyrohorns/cuentas-terminal';
export const terminalDir = (service: DualService): string => `${TERMINAL_BASE}/${service}`;
/** Llave de OpenRouter de la terminal (la de la app sigue en el almacén cifrado, con las demás nubes). */
export const OPENROUTER_TERMINAL_FILE = `${terminalDir('openrouter')}/llave`;
/** Sesión de Antigravity: relativa a su HOME (la de la app, en `/root`; la de la terminal, en su carpeta). */
export const AGY_TOKEN_REL = '.gemini/antigravity-cli/antigravity-oauth-token';

/**
 * Variables que eligen la cuenta de un servicio. Vacío para la app (lo de siempre). Antigravity no tiene variable propia: se le da otro
 * HOME. OpenRouter no es un programa: su llave va en `OPENROUTER_API_KEY`.
 */
export function slotEnv(service: DualService, slot: Slot): string {
  if (slot === 'app') return '';
  const dir = terminalDir(service);
  switch (service) {
    case 'claude':
      return `CLAUDE_CONFIG_DIR=${dir}`;
    case 'codex':
      return `CODEX_HOME=${dir}`;
    case 'opencode':
      return `XDG_DATA_HOME=${dir}/data`;
    case 'antigravity':
      return `HOME=${dir}`;
    case 'openrouter':
      return `OPENROUTER_API_KEY="$(cat ${OPENROUTER_TERMINAL_FILE} 2>/dev/null)"`;
  }
}

/** La orden con la cuenta elegida (`env VAR=… orden` también vale tras `&&` y dentro de `if`). */
export function withSlot(service: DualService, slot: Slot, command: string): string {
  const env = slotEnv(service, slot);
  if (!env) return command;
  return `mkdir -p ${terminalDir(service)} && env ${env} ${command}`;
}

const PROGRAM: Record<Exclude<DualService, 'openrouter'>, string> = { claude: 'claude', codex: 'codex', opencode: 'opencode', antigravity: 'agy' };

/** Servicios cuya cuenta de la terminal se elige (OpenRouter no: la llave de su Cuenta 1 está cifrada en la app y bash no la ve). */
export const TERMINAL_CHOICE_SERVICES = Object.keys(PROGRAM) as Exclude<DualService, 'openrouter'>[];

/** La cuenta que usa la terminal interactiva para ese servicio: la elegida o, si no se eligió, la Cuenta 2 (lo de siempre). */
export const cuentaTerminalDe = (elegidas: Partial<Record<DualService, Slot>>, service: DualService): Slot =>
  service === 'openrouter' ? 'terminal' : (elegidas[service] ?? 'terminal');

/**
 * Lo que se carga en cada terminal interactiva: con la Cuenta 2, una función que pone su carpeta; con la Cuenta 1, nada (y se quita la
 * función si quedaba de antes: el archivo se vuelve a cargar al tocar los botones «Claude» y «Codex»).
 */
export function terminalShellBlock(elegidas: Partial<Record<DualService, Slot>> = {}): string {
  const fns = TERMINAL_CHOICE_SERVICES.map((s) =>
    cuentaTerminalDe(elegidas, s) === 'terminal'
      ? `${PROGRAM[s]}() { mkdir -p ${terminalDir(s)}; env ${slotEnv(s, 'terminal')} ${PROGRAM[s]} "$@"; }`
      : `unset -f ${PROGRAM[s]} 2>/dev/null || true`,
  );
  // `env` busca el programa en el PATH, no la función: no se llama a sí misma.
  return [
    '# PyroHorns: cuentas de la terminal (spec 002). Lo escribe la app; se rehace solo.',
    ...fns,
    `[ -s ${OPENROUTER_TERMINAL_FILE} ] && export OPENROUTER_API_KEY="$(cat ${OPENROUTER_TERMINAL_FILE})"`,
    '',
  ].join('\n');
}

export const TERMINAL_SHELL_FILE = '/root/.pyrohorns/cuentas-terminal.sh';
const SOURCE_LINE = `case $- in *i*) [ -f ${TERMINAL_SHELL_FILE} ] && . ${TERMINAL_SHELL_FILE};; esac # PyroHorns cuentas`;

/**
 * Corre `command` con la cuenta que usa la terminal interactiva. Con la Cuenta 1 elegida para la terminal, la 1. Con la 2 (lo de
 * siempre): la 2 si ya se instalaron sus funciones (al iniciar esa cuenta o al elegirla), y si no, la 1. Las órdenes de la app no son
 * interactivas y, sin esto, mirarían siempre la 1. Escribe primero `CUENTA=terminal` o `CUENTA=app`.
 */
export function asInTerminal(service: DualService, command: string, elegida: Slot = 'terminal'): string {
  if (elegida === 'app') return `echo CUENTA=app; ${command}`;
  return (
    `if [ -f ${TERMINAL_SHELL_FILE} ] && grep -q 'PyroHorns cuentas' /root/.bashrc 2>/dev/null; ` +
    `then echo CUENTA=terminal; ${withSlot(service, 'terminal', command)}; else echo CUENTA=app; ${command}; fi`
  );
}

/**
 * Deja las funciones listas para la terminal interactiva (las órdenes de la app no las cargan: no son interactivas), con la cuenta
 * elegida para cada servicio. Idempotente: se rehace al iniciar la Cuenta 2 o al cambiar la elección.
 */
export function installTerminalShellScript(elegidas: Partial<Record<DualService, Slot>> = {}): string {
  return (
    `mkdir -p ${TERMINAL_BASE} && chmod 700 /root/.pyrohorns ${TERMINAL_BASE} && ` +
    `cat > ${TERMINAL_SHELL_FILE} <<'PYROEOF'\n${terminalShellBlock(elegidas)}PYROEOF\n` +
    `grep -q 'PyroHorns cuentas' /root/.bashrc 2>/dev/null || echo '${SOURCE_LINE}' >> /root/.bashrc`
  );
}

/**
 * Delante de una orden que se escribe en la terminal abierta (botones «Claude» y «Codex»): vuelve a cargar las funciones, por si la
 * cuenta elegida para la terminal cambió después de abrirla.
 */
export const terminalRefresh = (command: string): string => `[ -f ${TERMINAL_SHELL_FILE} ] && . ${TERMINAL_SHELL_FILE}; ${command}`;

export type DualState = 'ok' | 'no' | 'falta';
export type DualStatus = Record<DualService, Record<Slot, DualState>>;

const TAG: Record<DualService, string> = { claude: 'CLAUDE', codex: 'CODEX', opencode: 'OPENCODE', openrouter: 'OPENROUTER', antigravity: 'AGY' };

function checkFor(service: DualService, slot: Slot): string {
  const tag = `${TAG[service]} ${slot}`;
  const run = (cmd: string) => (slot === 'app' ? cmd : `env ${slotEnv(service, slot)} ${cmd}`);
  switch (service) {
    case 'claude':
      return `if command -v claude >/dev/null; then ${run('claude auth status --json')} 2>/dev/null | grep -Eq '"loggedIn": *true' && echo "${tag} ok" || echo "${tag} no"; else echo "${tag} falta"; fi`;
    case 'codex':
      return `if command -v codex >/dev/null; then ${run('codex login status')} 2>&1 | grep -qiE '^logged in' && echo "${tag} ok" || echo "${tag} no"; else echo "${tag} falta"; fi`;
    case 'opencode': {
      const data = slot === 'app' ? '/root/.local/share' : `${terminalDir('opencode')}/data`;
      // Sin llave también funciona (modelos gratis): «ok» solo dice que esta cuenta tiene su llave o sesión propia.
      return `if command -v opencode >/dev/null; then [ -s ${data}/opencode/auth.json ] && grep -q '"' ${data}/opencode/auth.json && echo "${tag} ok" || echo "${tag} no"; else echo "${tag} falta"; fi`;
    }
    case 'antigravity': {
      const home = slot === 'app' ? '/root' : terminalDir('antigravity');
      return `if command -v agy >/dev/null; then [ -f ${home}/${AGY_TOKEN_REL} ] && echo "${tag} ok" || echo "${tag} no"; else echo "${tag} falta"; fi`;
    }
    case 'openrouter':
      // La llave de la app está en el almacén cifrado (la mira la app); aquí solo la de la terminal.
      return slot === 'app' ? '' : `[ -s ${OPENROUTER_TERMINAL_FILE} ] && echo "${tag} ok" || echo "${tag} no"`;
  }
}

/** Una línea por servicio y cuenta: «CLAUDE app ok», «AGY terminal no»… */
export function dualStatusScript(): string {
  const parts = DUAL_SERVICES.flatMap((s) => SLOTS.map((slot) => checkFor(s, slot))).filter(Boolean);
  return `exec 2>&1 </dev/null; ${parts.join('; ')}`;
}

/** Solo una cuenta de un servicio (para el relevo entre cuentas): la misma línea que `dualStatusScript`. */
export function dualCheckScript(service: DualService, slot: Slot): string {
  return `exec 2>&1 </dev/null; ${checkFor(service, slot) || 'true'}`;
}

export function emptyDualStatus(): DualStatus {
  return Object.fromEntries(DUAL_SERVICES.map((s) => [s, { app: 'no', terminal: 'no' }])) as DualStatus;
}

export function parseDualStatus(output: string, openrouterApp = false): DualStatus {
  const out = emptyDualStatus();
  const byTag = Object.fromEntries(Object.entries(TAG).map(([s, t]) => [t, s as DualService]));
  for (const line of output.split('\n')) {
    const m = /^(CLAUDE|CODEX|OPENCODE|OPENROUTER|AGY) (app|terminal) (ok|no|falta)$/.exec(line.trim());
    const service = m ? byTag[m[1]!] : undefined;
    if (!m || !service) continue;
    out[service][m[2] as Slot] = m[3] as DualState;
  }
  out.openrouter.app = openrouterApp ? 'ok' : 'no';
  return out;
}

/** Cierra solo esa cuenta: la otra no se toca. */
export function dualLogoutScript(service: DualService, slot: Slot): string {
  switch (service) {
    case 'claude':
      return `exec 2>&1; ${withSlot(service, slot, 'claude auth logout')}`;
    case 'codex':
      return `exec 2>&1; ${withSlot(service, slot, 'codex logout')}`;
    case 'opencode':
      return `exec 2>&1; rm -f ${slot === 'app' ? '/root/.local/share' : `${terminalDir('opencode')}/data`}/opencode/auth.json`;
    case 'antigravity':
      return `exec 2>&1; rm -f ${slot === 'app' ? '/root' : terminalDir('antigravity')}/${AGY_TOKEN_REL}`;
    case 'openrouter':
      return `exec 2>&1; rm -f ${OPENROUTER_TERMINAL_FILE}`;
  }
}

const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Guarda la llave de OpenRouter de la terminal (solo legible por root). */
export const openrouterTerminalKeyScript = (key: string): string =>
  `exec 2>&1; mkdir -p ${terminalDir('openrouter')} && umask 077 && printf '%s' ${sq(key.trim())} > ${OPENROUTER_TERMINAL_FILE} && chmod 600 ${OPENROUTER_TERMINAL_FILE}`;

/** La cuenta que usa un agente en el Taller y el chat general: la elegida o, si no se eligió, la Cuenta 1. */
export const cuentaDe = (elegidas: Partial<Record<DualService, Slot>>, service: DualService): Slot => elegidas[service] ?? 'app';

/**
 * Las cuentas que se ofrecen al escoger el agente: la 1 siempre; la 2 si tiene sesión (o llave), si ya está elegida o si aún no se sabe
 * (mientras se mira). Si no, en su lugar va «＋ Cuenta 2», que lleva a iniciarla.
 */
export function cuentasVisibles(state: Partial<Record<Slot, DualState>> | undefined, elegida: Slot): Slot[] {
  const second = !state || state.terminal === undefined || state.terminal === 'ok' || elegida === 'terminal';
  return second ? ['app', 'terminal'] : ['app'];
}

/** «Cuenta 1 ✓», «Cuenta 2 · sin sesión» (OpenCode y OpenRouter: «sin llave»)… Sin estado conocido, solo el nombre. */
export function cuentaChip(service: DualService, slot: Slot, state: DualState | undefined): string {
  if (state === 'ok') return `${SLOT_LABEL[slot]} ✓`;
  if (state === 'no') return `${SLOT_LABEL[slot]} · ${service === 'opencode' || service === 'openrouter' ? 'sin llave' : 'sin sesión'}`;
  if (state === 'falta') return `${SLOT_LABEL[slot]} · sin instalar`;
  return SLOT_LABEL[slot];
}

/** Lo que dice cada cuenta en el Inicio de sesión. */
export function dualLine(state: DualState | undefined): string {
  if (state === undefined) return 'Mirando…';
  if (state === 'ok') return '✓ Conectada';
  if (state === 'falta') return 'No instalado: se instala al iniciar sesión';
  return 'Sin iniciar sesión';
}

/** Una llave aceptable: sin espacios ni comillas (así va segura en la orden y en el JSON). */
export const validKey = (key: string): boolean => /^[A-Za-z0-9._:-]{8,300}$/.test(key.trim());

/**
 * La llave de pago de OpenCode para esa cuenta (su `auth.json`, proveedor «opencode»). Sin llave, OpenCode sigue con sus modelos gratis.
 * Solo llaves válidas (`validKey`).
 */
export function opencodeKeyScript(slot: Slot, key: string): string {
  const dir = `${opencodeDataDir(slot)}/opencode`;
  return `exec 2>&1; mkdir -p ${dir} && umask 077 && printf '%s' '{"opencode":{"type":"api","key":"${key.trim()}"}}' > ${dir}/auth.json && chmod 600 ${dir}/auth.json && { ${registrarLlaveScript(slot)}; }`;
}

/** La llave dentro de un `auth.json` de OpenCode 1 (o null). */
export const llaveDeAuth = (texto: string): string | null => /"key"\s*:\s*"([A-Za-z0-9._:-]{8,300})"/.exec(texto)?.[1] ?? null;

/** Carpeta de datos (`XDG_DATA_HOME`) de OpenCode de cada cuenta. */
export const opencodeDataDir = (slot: Slot): string => (slot === 'app' ? '/root/.local/share' : `${terminalDir('opencode')}/data`);
/** Donde queda la llave de pago de cada cuenta (formato de OpenCode 1; la app la sigue leyendo de ahí). */
export const opencodeAuthFile = (slot: Slot): string => `${opencodeDataDir(slot)}/opencode/auth.json`;

/**
 * P069: OpenCode 2 ya no lee `auth.json`: la llave hay que conectarla como integración, y su `opencode auth login` solo funciona en una
 * terminal interactiva. Se enciende un servidor aparte con la carpeta de esa cuenta, se pide su catálogo (sin eso responde «Integration
 * not found») y se conecta la llave a «opencode-go» (la suscripción OpenCode Go, con sus modelos de pago) y a «opencode» (Zen). La llave
 * va en un archivo temporal (no en la línea de órdenes) y se borra. Escribe «LLAVE <integración> <código HTTP>» (204 = conectada).
 */
export function registrarLlaveScript(slot: Slot): string {
  const data = opencodeDataDir(slot);
  const curl = 'curl -s -u "opencode:$PW"';
  return [
    `K=$(sed -n 's/.*"key":"\\([^"]*\\)".*/\\1/p' ${data}/opencode/auth.json 2>/dev/null)`,
    'if [ -n "$K" ] && command -v opencode >/dev/null && command -v curl >/dev/null; then',
    'P=$((41000 + RANDOM % 9000)); PW=$(head -c 12 /dev/urandom | od -An -tx1 | tr -d " \\n"); T=$(mktemp)',
    `( cd /tmp && XDG_DATA_HOME=${data} OPENCODE_SERVER_PASSWORD=$PW exec opencode serve --hostname 127.0.0.1 --port $P >/dev/null 2>&1 ) & S=$!`,
    `for i in $(seq 1 40); do ${curl} -f -o /dev/null http://127.0.0.1:$P/api/integration && break; sleep 1; done`,
    `printf '{"key":"%s"}' "$K" > $T`,
    `for I in opencode-go opencode; do for t in 1 2 3 4 5; do C=$(${curl} -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' --data @$T http://127.0.0.1:$P/api/integration/$I/connect/key); [ "$C" = 204 ] && break; sleep 2; done; echo "LLAVE $I $C"; done`,
    'rm -f $T; kill $S 2>/dev/null; pkill -f "opencode serve --hostname 127.0.0.1 --port $P" 2>/dev/null',
    'fi',
  ].join('\n');
}

/** Antes de abrir Antigravity con la Cuenta 2: su HOME, con los mismos ajustes que la Cuenta 1 (carpetas de confianza; no su sesión), copiados cada vez. */
export const agyTerminalPrefix = (): string => {
  const dir = terminalDir('antigravity');
  return `mkdir -p ${dir}/.gemini/antigravity-cli && { cp -f /root/.gemini/antigravity-cli/settings.json ${dir}/.gemini/antigravity-cli/ 2>/dev/null || true; } && export HOME=${dir};`;
};

/** ¿Ya tiene sesión la Cuenta 2 de Antigravity? Imprime «SI» si la tiene. */
export const agyTerminalTokenScript = (): string => `[ -f ${terminalDir('antigravity')}/${AGY_TOKEN_REL} ] && echo SI || echo NO`;

/**
 * El servicio de doble cuenta de un agente del Taller o del chat general, o null si no tiene (DeepSeek Harness, local, otras nubes).
 * `cloudProvider`: la nube elegida en «Nube (API)» o en el chat general.
 */
export function dualOfAgent(agent: string, cloudProvider?: string): DualService | null {
  if (agent === 'claude' || agent === 'codex' || agent === 'opencode') return agent;
  if (agent === 'agy') return 'antigravity';
  if (agent === 'cloud' && cloudProvider === 'openrouter') return 'openrouter';
  return null;
}

/**
 * Lo que se pone antes de la orden de un agente para que use la cuenta elegida (`''` con la de la app). Claude y Codex comparten con la
 * cuenta de la app su historial de conversaciones (no su sesión): así el avance y los saltos de agente siguen igual con cualquiera.
 */
export function slotPrefix(service: DualService, slot: Slot): string {
  if (slot === 'app') return '';
  const dir = terminalDir(service);
  // `-L` también: un enlace a algo que aún no existe cuenta como hecho (si no, `ln` falla y la cadena se corta).
  const link = (target: string, name: string) => `{ [ -e ${dir}/${name} ] || [ -L ${dir}/${name} ] || ln -s ${target} ${dir}/${name}; }`;
  switch (service) {
    case 'claude':
      return `mkdir -p ${dir} /root/.claude/projects && ${link('/root/.claude/projects', 'projects')} && ${link('/root/.claude/agents', 'agents')} && ${link('/root/.claude/CLAUDE.md', 'CLAUDE.md')} && export CLAUDE_CONFIG_DIR=${dir}; `;
    case 'codex':
      return `mkdir -p ${dir} /root/.codex/sessions && ${link('/root/.codex/sessions', 'sessions')} && export CODEX_HOME=${dir}; `;
    case 'antigravity':
      return `${agyTerminalPrefix()} `;
    case 'opencode':
      return `mkdir -p ${dir}/data && export XDG_DATA_HOME=${dir}/data; `;
    case 'openrouter':
      return `export ${slotEnv('openrouter', 'terminal')}; `;
  }
}

/** Carpeta de datos (con la sesión) de OpenCode para su servidor; null con la cuenta de la app (la de siempre). Los ajustes son comunes. */
export const opencodeDataHome = (slot: Slot): string | null => (slot === 'app' ? null : `${terminalDir('opencode')}/data`);

/** Saca la llave de OpenRouter de la terminal de lo que devuelve `linuxRun` («código\nsalida»). */
export function keyFromRun(raw: string): string | null {
  const lines = raw.split('\n');
  if (lines[0]?.trim() !== '0') return null;
  const key = lines.slice(1).join('').trim();
  return validKey(key) ? key : null;
}
