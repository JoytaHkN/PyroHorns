// Spec 002: dos cuentas por agente (app y terminal), independientes. Las órdenes se corren de verdad en bash con rutas temporales.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  cuentaDe,
  dualLogoutScript,
  dualStatusScript,
  DUAL_SERVICES,
  installTerminalShellScript,
  parseDualStatus,
  slotEnv,
  terminalDir,
  terminalShellBlock,
  withSlot,
} from '@/lib/cuentas-dobles';
import { check, done } from './helpers';

// Estado por defecto y elección.
check(cuentaDe({}, 'claude') === 'app' && cuentaDe({ claude: 'terminal' }, 'claude') === 'terminal' && cuentaDe({ claude: 'terminal' }, 'codex') === 'app', 'por defecto, la cuenta de la app; cada agente elige la suya');

// La cuenta de la app no cambia nada de lo de siempre; la de la terminal va a su carpeta.
check(DUAL_SERVICES.every((s) => slotEnv(s, 'app') === '' && withSlot(s, 'app', 'x') === 'x'), 'la cuenta de la app usa las carpetas de siempre');
check(slotEnv('claude', 'terminal') === `CLAUDE_CONFIG_DIR=${terminalDir('claude')}` && slotEnv('codex', 'terminal') === `CODEX_HOME=${terminalDir('codex')}`, 'Claude y Codex de la terminal, en su carpeta');
check(slotEnv('antigravity', 'terminal') === `HOME=${terminalDir('antigravity')}` && slotEnv('opencode', 'terminal').includes('XDG_DATA_HOME='), 'Antigravity con su propio HOME (otro inicio de Google) y OpenCode con sus datos');
check(new Set(DUAL_SERVICES.map(terminalDir)).size === DUAL_SERVICES.length, 'cada servicio de la terminal tiene su carpeta');

// Lectura del estado: cada cuenta por separado.
const st = parseDualStatus('CLAUDE app ok\nCLAUDE terminal no\nCODEX app falta\nAGY terminal ok\nOPENCODE app no\nbasura', true);
check(st.claude.app === 'ok' && st.claude.terminal === 'no' && st.codex.app === 'falta' && st.antigravity.terminal === 'ok' && st.antigravity.app === 'no', 'el estado de una cuenta no se mezcla con el de la otra');
check(st.openrouter.app === 'ok' && parseDualStatus('').openrouter.app === 'no', 'OpenRouter de la app sale del almacén cifrado');

// De verdad en bash: programas de mentira que guardan su «sesión» donde les dicen, en un /root temporal.
const root = mkdtempSync(join(tmpdir(), 'cuentas-'));
const bin = join(root, 'bin');
mkdirSync(bin);
const fake = (name: string, body: string) => {
  writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
  chmodSync(join(bin, name), 0o755);
};
// claude: la sesión está en $CLAUDE_CONFIG_DIR o en $HOME/.claude.
fake('claude', `d="\${CLAUDE_CONFIG_DIR:-$HOME/.claude}"; case "$1 $2" in "auth login") mkdir -p "$d"; touch "$d/sesion";; "auth logout") rm -f "$d/sesion";; "auth status") [ -f "$d/sesion" ] && echo '{"loggedIn": true}' || echo '{"loggedIn": false}';; esac`);
fake('codex', `d="\${CODEX_HOME:-$HOME/.codex}"; case "$1 $2" in "login ") mkdir -p "$d"; touch "$d/auth";; "logout ") rm -f "$d/auth";; "login status") [ -f "$d/auth" ] && echo 'Logged in using ChatGPT' || echo 'Not logged in';; esac`);
const fix = (s: string) => s.split('/root').join(join(root, 'home'));
const sh = (script: string) => execFileSync('bash', ['-c', fix(script)], { env: { ...process.env, PATH: `${bin}:/usr/bin:/bin`, HOME: join(root, 'home') }, encoding: 'utf8' });
mkdirSync(join(root, 'home'));
try {
  sh('claude auth login'); // la sesión de siempre = la de la app
  sh(withSlot('codex', 'terminal', 'codex login'));
  let s = parseDualStatus(sh(dualStatusScript()));
  check(s.claude.app === 'ok' && s.claude.terminal === 'no', 'iniciar la de la app no conecta la de la terminal');
  check(s.codex.terminal === 'ok' && s.codex.app === 'no', 'iniciar la de la terminal no conecta la de la app');
  sh(withSlot('claude', 'terminal', 'claude auth login'));
  sh(dualLogoutScript('claude', 'app'));
  s = parseDualStatus(sh(dualStatusScript()));
  check(s.claude.app === 'no' && s.claude.terminal === 'ok', 'cerrar una cuenta deja la otra disponible');
  check(s.opencode.app === 'falta' && s.antigravity.terminal === 'falta', 'sin instalar: «falta» en las dos');

  // La terminal interactiva carga las funciones; las órdenes de la app (no interactivas) no.
  sh(installTerminalShellScript());
  sh(installTerminalShellScript());
  const rc = readFileSync(join(root, 'home', '.bashrc'), 'utf8');
  check(rc.split('PyroHorns cuentas').length === 2, 'la línea en .bashrc se añade una sola vez');
  const env = { ...process.env, PATH: `${bin}:/usr/bin:/bin`, HOME: join(root, 'home') };
  const inter = execFileSync('bash', ['-ic', fix(`. ${join(root, 'home', '.bashrc')} >/dev/null 2>&1; claude auth status`)], { env, encoding: 'utf8' });
  const nonInter = execFileSync('bash', ['-c', `claude auth status`], { env, encoding: 'utf8' });
  check(inter.includes('true') && nonInter.includes('false'), 'en la terminal, `claude` usa la cuenta de la terminal; fuera, la de la app');
  check(fix(terminalShellBlock()).includes('agy() {') && terminalShellBlock().includes('OPENROUTER_API_KEY'), 'también Antigravity, OpenCode y la llave de OpenRouter');
} finally {
  rmSync(root, { recursive: true, force: true });
}

done();
