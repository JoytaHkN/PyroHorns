// Spec 002: dos cuentas por agente (app y terminal), independientes. Las órdenes se corren de verdad en bash con rutas temporales.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  asInTerminal,
  cuentaDe,
  dualLine,
  dualOfAgent,
  keyFromRun,
  opencodeDataHome,
  slotPrefix,
  dualLogoutScript,
  opencodeKeyScript,
  validKey,
  dualStatusScript,
  DUAL_SERVICES,
  installTerminalShellScript,
  parseDualStatus,
  slotEnv,
  terminalDir,
  terminalShellBlock,
  withSlot,
} from '@/lib/cuentas-dobles';
import { loginScript } from '@/lib/inicio-sesion';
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


// T003 y T004: la pantalla muestra OpenRouter y cada cuenta por separado, con acciones solo para ella.
const screen = readFileSync(join(process.cwd(), 'src/app/inicio-sesion.tsx'), 'utf8');
const prog = screen.slice(screen.indexOf('CUENTAS DE PROGRAMACIÓN'), screen.indexOf('AGENTES LOCALES'));
check(prog.includes('<T weight="semibold">OpenRouter</T>') && prog.includes("slotRow('openrouter', 'app'") && prog.includes("slotRow('openrouter', 'terminal'"), 'OpenRouter es una entrada propia de «Cuentas de programación», con sus dos cuentas');
check(prog.includes("slotRow(s.id, 'terminal'") && prog.includes("s.id !== 'github'"), 'Claude y Codex muestran también su cuenta de la terminal (GitHub sigue con una)');
check(screen.includes("slotRow('antigravity', 'terminal'") && screen.includes("slotRow('opencode', 'app'") && screen.includes("slotRow('opencode', 'terminal'"), 'Antigravity y OpenCode también, por separado');
check(screen.includes('signOutSlot(service, slot, label)') && screen.includes('dualLogoutScript(service, slot)'), '«Cerrar sesión» cierra solo esa cuenta');
check(dualLine(undefined) === 'Mirando…' && dualLine('ok') === '✓ Conectada' && dualLine('no') === 'Sin iniciar sesión', 'cada cuenta dice su estado');
check(loginScript('claude').endsWith('claude auth login --claudeai') && !loginScript('claude').includes('CLAUDE_CONFIG_DIR'), 'iniciar la de la app, como siempre');
check(loginScript('codex', 'terminal').includes(`env CODEX_HOME=${terminalDir('codex')} codex login --device-auth`) && loginScript('claude', 'terminal').includes('PyroHorns cuentas'), 'iniciar la de la terminal la guarda aparte y deja la terminal lista');

// T005: OpenCode sin clave sigue; la llave de pago es de cada cuenta.
check(validKey('sk-or-v1-abc123def456') && !validKey('con espacio') && !validKey("x'; rm -rf /") && !validKey('corta'), 'solo llaves válidas (nada que rompa la orden)');


// T006: al elegir el agente se elige la cuenta (Taller y chat general), aunque no esté conectada.
check(dualOfAgent('claude') === 'claude' && dualOfAgent('agy') === 'antigravity' && dualOfAgent('cloud', 'openrouter') === 'openrouter' && dualOfAgent('cloud', 'gemini') === null && dualOfAgent('dsh') === null, 'cada agente del Taller sabe cuál es su doble cuenta');
const opciones = readFileSync(join(process.cwd(), 'src/components/agent-options.tsx'), 'utf8');
const picker = readFileSync(join(process.cwd(), 'src/components/agent-picker.tsx'), 'utf8');
const selector = readFileSync(join(process.cwd(), 'src/components/cuenta-selector.tsx'), 'utf8');
check(opciones.includes('dualOfAgent(agent, options.cloudProvider)') && opciones.includes('<CuentaSelector service={dual} />'), 'el Taller deja elegir la cuenta del agente');
check(['opencode', 'antigravity', 'openrouter'].every((x) => picker.includes(`<CuentaSelector service="${x}" />`)), 'el chat general también (OpenCode, Antigravity y OpenRouter)');
check(selector.includes('SLOTS.map') && !selector.includes('disabled'), 'las dos cuentas se pueden elegir, conectadas o no');


// T007: cada agente arranca con la cuenta elegida (Taller, chat general, servidor de OpenCode, llave de OpenRouter y sondas del relevo).
const rd = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const store = rd('src/store/agent.ts');
check(store.includes("slotPrefix('claude', slotOf('claude')) + agentScript(") && store.includes("|${slotOf('claude')}`"), 'Claude del Taller arranca con su cuenta y se reabre si cambia');
check(store.includes("${slotPrefix('codex', codexSlot)}exec codex") && store.includes("codexSlot !== slotOf('codex')"), 'Codex del Taller también');
check(store.includes("slotPrefix('antigravity', slotOf('antigravity'))") && store.includes("saveSession('agy', agyKey(path)"), 'Antigravity del Taller, con la conversación de esa cuenta');
check(rd('src/lib/agy-local.ts').includes("slotPrefix('antigravity', slot) + agyTurnScript("), 'Antigravity del chat general también');
check(rd('src/lib/opencode-local.ts').includes('openCodeStart(shareStorage(), dataHome)') && rd('modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/PyroHornsOpenCode.kt').includes('put("XDG_DATA_HOME", dataHome)'), 'el servidor de OpenCode usa la sesión de la cuenta elegida');
check(opencodeDataHome('app') === null && opencodeDataHome('terminal') === `${terminalDir('opencode')}/data`, 'OpenCode con la de la app usa sus carpetas de siempre');
check(rd('src/lib/cloud.ts').includes('createCloudProvider(expoFetch as unknown as CloudFetch, agentCloudKey)') && store.includes('await agentCloudKey(provider.id)'), 'el chat y la Nube del Taller usan la llave de OpenRouter de la cuenta elegida');
check(rd('src/lib/agent-relief-probe.ts').includes("withSlot('codex', cuentaDe(") && rd('src/lib/agent-relief-probe.ts').includes('agentCloudKey('), 'los saltos de agente miran la cuenta elegida');
check(keyFromRun('0\nsk-or-v1-ejemplo123\n') === 'sk-or-v1-ejemplo123' && keyFromRun('1\ncat: no existe') === null && keyFromRun('0\n') === null, 'la llave de la terminal se lee bien y sin ella no hay llave');
check(slotPrefix('claude', 'app') === '' && slotPrefix('codex', 'app') === '' && slotPrefix('antigravity', 'app') === '', 'con la cuenta de la app, nada cambia');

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

  // El avance se comparte (historial de conversaciones), la sesión no.
  sh(`${slotPrefix('claude', 'terminal')} claude auth status >/dev/null; echo conversacion > /root/.claude/projects/p.jsonl`);
  check(readFileSync(join(root, 'home', '.pyrohorns/cuentas-terminal/claude/projects/p.jsonl'), 'utf8').includes('conversacion'), 'la cuenta de la terminal ve el historial de conversaciones (el avance sigue)');
  check(sh(`${slotPrefix('claude', 'terminal')} claude auth status`).includes('true') && sh('claude auth status').includes('false'), 'y cada una conserva su propia sesión');
  // OpenCode: llave de pago por cuenta, sin tocar la otra; sin llave no hay auth.json (modo gratis).
  sh(opencodeKeyScript('terminal', 'llave-de-ejemplo-123'));
  const ocT = readFileSync(join(root, 'home', '.pyrohorns/cuentas-terminal/opencode/data/opencode/auth.json'), 'utf8');
  check(JSON.parse(ocT).opencode.key === 'llave-de-ejemplo-123', 'la llave de pago de la terminal queda en su auth.json');
  check(!sh('ls ' + join(root, 'home', '.local/share/opencode') + ' 2>/dev/null || echo NADA').includes('auth.json'), 'la cuenta de la app de OpenCode sigue sin llave (modelos gratis)');
  // El botón «Codex» de la terminal mira la cuenta que usará `codex` ahí: la de la app hasta que se prepara la de la terminal.
  const antes = sh(asInTerminal('codex', 'codex login status'));
  check(antes.includes('CUENTA=app') && antes.includes('Not logged in'), 'sin preparar la terminal, el botón mira la cuenta de la app');
  // La terminal interactiva carga las funciones; las órdenes de la app (no interactivas) no.
  sh(installTerminalShellScript());
  sh(installTerminalShellScript());
  const despues = sh(asInTerminal('codex', 'codex login status'));
  check(despues.includes('CUENTA=terminal') && despues.includes('Logged in using ChatGPT'), 'ya preparada, mira la de la terminal (con sesión aunque la de la app no la tenga)');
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

// Lo que se repetía de más: la llave de la terminal se leía de Debian en cada llamada a la nube, la pantalla arrancaba Debian una vez
// más para las cuentas dobles y la espera de Antigravity lanzaba una mirada nueva cada 2 s aunque la anterior no hubiera vuelto.
{
  const cloud = readFileSync(join(process.cwd(), 'src/lib/cloud.ts'), 'utf8');
  check(/terminalKey && Date\.now\(\) - terminalKey\.at < TERMINAL_KEY_MS/.test(cloud) && (screen.match(/forgetTerminalCloudKey\(\)/g) ?? []).length >= 2, 'la llave de OpenRouter de la terminal se guarda unos minutos y se olvida al cambiarla o quitarla');
  check(screen.includes('runJob(`${statusScript()}; ${dualStatusScript()}`') && !screen.includes('runJob(dualStatusScript()'), 'las cuentas de siempre y las dobles se miran en un solo arranque');
  check(/if \(looking\) return;/.test(screen), 'Antigravity: no se lanza otra mirada hasta que vuelva la anterior');
}

// Kotlin no se compila aquí: `@Synchronized` solo vale para funciones (el 29/12 cayó encima de una propiedad y el APK no compiló).
{
  const dir = join(process.cwd(), 'modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama');
  const malos: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.kt'))) {
    const lines = readFileSync(join(dir, f), 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (l.trim() !== '@Synchronized') return;
      let j = i + 1;
      while (j < lines.length && /^\s*(\/\*\*|\*|\/\/|@\w+\s*$|$)/.test(lines[j] ?? '')) j++;
      if (!/\bfun\b/.test(lines[j] ?? '')) malos.push(`${f}:${i + 1}`);
    });
  }
  check(malos.length === 0, `@Synchronized solo sobre funciones (${malos.join(', ')})`);
}

done();
