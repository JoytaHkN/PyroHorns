/**
 * Etapa 6: Codex (Apache-2.0) y OpenCode (MIT) en el Debian de la app, desde sus publicaciones oficiales de GitHub, arm64.
 * Versión y huella fijadas (S12-C, consultadas el 2026-12-09): si la descarga no coincide, no se instala.
 */
import type { Access } from '@/lib/workshop';

export type AgentId = 'claude' | 'codex' | 'opencode' | 'agy';

export const AGENTS_CLI: { id: AgentId; label: string }[] = [
  { id: 'claude', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'agy', label: 'Antigravity' },
];

export const CLI = {
  codex: {
    version: '0.175.0',
    url: 'https://github.com/openai/codex/releases/download/rust-v0.175.0/codex-aarch64-unknown-linux-musl.tar.gz',
    sha256: 'c0a23098ae235cb4336e04fe86a19dc0ffc81bcbcc07f7c1cc5e39dc88e11bad',
    binary: 'codex-aarch64-unknown-linux-musl',
    // Ejecutor de comandos de Codex (paquete aparte en la release oficial, S12-C).
    extras: [
      {
        name: 'codex-code-mode-host',
        url: 'https://github.com/openai/codex/releases/download/rust-v0.175.0/codex-code-mode-host-aarch64-unknown-linux-musl.tar.gz',
        sha256: '04f160c7fe00678cbd307dee2287d30bfd04327a25fb6be945966c4bfa091611',
        binary: 'codex-code-mode-host-aarch64-unknown-linux-musl',
      },
    ],
  },
  opencode: {
    version: '2.4.6',
    url: 'https://github.com/anomalyco/opencode/releases/download/v2.4.6/opencode-linux-arm64.tar.gz',
    sha256: '80cc40d5e38bdd55b70582cb640b94a2f66d336868d3683d1265304119df65b1',
    binary: 'opencode',
  },
  // Sin licencia: no se empaqueta, se descarga en el teléfono. Sus condiciones permiten usarlo sin modificar (P59).
  agy: {
    version: '1.5.27',
    url: 'https://github.com/google-antigravity/antigravity-cli/releases/download/1.5.27/agy_cli_linux_arm64.tar.gz',
    sha256: 'bd48b7c4d813475221540ed0dc6e1b7bdc5403f7a7542dab0a7f420bd44ae54d',
    binary: 'antigravity',
  },
} as const;

/** Codex no tiene un «preguntar cada vez»: en solo lectura pide permiso para escribir o salir. */
const CODEX_ACCESS: Record<Access, string> = {
  plan: '-s read-only -a never',
  ask: '-s read-only -a on-request',
  edits: '-s workspace-write -a on-request',
  full: '--dangerously-bypass-approvals-and-sandbox',
};

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Dónde se guarda la versión instalada, para notar cuando esta build de la app sube el pin y hay que reinstalar. */
const versionFile = (id: string) => `/usr/local/bin/.${id}-version`;

export function installCli(id: keyof typeof CLI): string {
  const c = CLI[id];
  const main =
    `{ [ "$(cat ${versionFile(id)} 2>/dev/null)" = "${c.version}" ] && command -v ${id} >/dev/null || { apt update && apt install -y curl ca-certificates git && d=$(mktemp -d) && ` +
    `curl -fL --retry 8 -C - -o "$d/p.tgz" ${c.url} && echo "${c.sha256}  $d/p.tgz" | sha256sum -c - && ` +
    `tar -xzf "$d/p.tgz" -C "$d" && install -m 0755 "$d/${c.binary}" /usr/local/bin/${id} && echo "${c.version}" > ${versionFile(id)} && rm -rf "$d"; }; }`;
  const extras = 'extras' in c ? c.extras : [];
  const extraSteps = extras.map(
    (e) =>
      `{ [ "$(cat ${versionFile(e.name)} 2>/dev/null)" = "${c.version}" ] && command -v ${e.name} >/dev/null || { apt update && apt install -y curl ca-certificates && d=$(mktemp -d) && ` +
      `curl -fL --retry 8 -C - -o "$d/e.tgz" ${e.url} && echo "${e.sha256}  $d/e.tgz" | sha256sum -c - && ` +
      `tar -xzf "$d/e.tgz" -C "$d" && install -m 0755 "$d/${e.binary}" /usr/local/bin/${e.name} && echo "${c.version}" > ${versionFile(e.name)} && rm -rf "$d"; }; }`,
  );
  return [main, ...extraSteps].join(' && ');
}

/**
 * «Reinstalar la versión de esta app» (botón en /agentes-cli): borra lo que hubiera y vuelve a poner exactamente la
 * versión fijada y verificada en CLI (nunca una ajena): es el "revertir" seguro cuando algo se instaló mal o se quiere
 * confirmar que se está en la versión que trae PyroHorns.
 */
export function reinstallCli(id: keyof typeof CLI): string {
  const c = CLI[id];
  const extras = 'extras' in c ? c.extras.flatMap((e) => [`/usr/local/bin/${e.name}`, versionFile(e.name)]) : [];
  return `rm -f ${[`/usr/local/bin/${id}`, versionFile(id), ...extras].join(' ')}; ${installCli(id)}`;
}

/*
 * Un solo inicio de Codex (aprobado el 2026-12-28). La terminal, Perfil → Inicio de sesión y el Taller corren en el mismo Debian
 * (HOME=/root), así que comparten la instalación y la cuenta (/root/.codex). Se instala una sola vez, desde cualquiera de los
 * dos sitios, y la cuenta se asocia solo en Perfil: los demás la comprueban y, si falta, mandan allí. Antes la terminal abría
 * Codex sin cuenta (su propia pantalla de entrada) y el Taller esperaba ≈ 30 s de reintentos hasta un «401 Unauthorized».
 */

/** Dónde se asocia la cuenta de Codex. */
export const CODEX_ASOCIAR = 'Perfil → Inicio de sesión → ChatGPT (Codex)';
/** Lo que se dice cuando Codex no tiene cuenta (sin comillas simples: va dentro de un `echo '…'`). */
export const CODEX_SIN_CUENTA = `Codex no tiene una cuenta asociada. Asóciala una vez en ${CODEX_ASOCIAR}.`;
/** El mismo aviso en el Taller o el chat, diciendo cuál de las dos cuentas falta (spec 002: la app y la terminal tienen la suya). */
export const codexSinCuenta = (slot: 'app' | 'terminal'): string =>
  `Codex no tiene asociada la cuenta ${slot === 'terminal' ? 'de la terminal' : 'de la app'}. Asóciala una vez en ${CODEX_ASOCIAR}.`;

/** Comprueba que el ejecutor de comandos de Codex arranca (sin él, Codex no puede correr órdenes). */
export const codexValidarEjecutor = (): string =>
  `{ codex-code-mode-host --help >/dev/null 2>&1 || { echo 'El ejecutor de comandos de Codex (codex-code-mode-host) no arranca: reinstálalo en Perfil → Agentes del Taller → Versiones y actualizaciones.'; false; }; }`;

/**
 * Deja Codex listo: instala o actualiza Codex y su ejecutor de comandos (solo si falta o cambió la versión fijada, con su huella)
 * y comprueba que el ejecutor arranca. La misma para la terminal, Perfil y la terminal del proyecto.
 */
export const codexPreparar = (): string => `${installCli('codex')} && ${codexValidarEjecutor()}`;

/** Abre Codex solo si tiene cuenta (`codex login status` sale con 0; sin cuenta, con 1); si no, dice dónde asociarla. */
export const codexSiHayCuenta = (run: string): string =>
  `if codex login status >/dev/null 2>&1; then ${run}; else echo '${CODEX_SIN_CUENTA}'; fi`;

/** Lo que escribe el botón «Codex» de la terminal: lo deja listo (sin repetir lo hecho) y lo abre si ya tiene cuenta. */
export const CODEX_COMMAND = `${codexPreparar()} && ${codexSiHayCuenta('codex')}`;

/** Lo que se escribe en la terminal del proyecto: instala si falta y abre el agente. */
export function cliCommand(id: keyof typeof CLI, path: string, access: Access): string {
  // Antigravity va siempre en modo plan: se eligió que solo converse y planifique (P59, 2c).
  const run = id === 'codex' ? codexSiHayCuenta(`codex ${CODEX_ACCESS[access]}`) : id === 'agy' ? 'agy --mode plan' : 'opencode';
  return `${id === 'codex' ? codexPreparar() : installCli(id)} && cd ${quote(path)} && git config --global --replace-all safe.directory '*' && git config --global core.createObject rename && ${run}`;
}
