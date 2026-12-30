// Un solo inicio de Codex y su círculo de uso en el Taller (aprobados el 2026-12-28). Las salidas de `codex login status` y de
// `account/read` son las reales de la CLI 0.175 (con una carpeta de Codex vacía para la de «sin cuenta»).
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLI, CODEX_ASOCIAR, CODEX_COMMAND, CODEX_SIN_CUENTA, cliCommand, codexPreparar, codexSiHayCuenta, codexSinCuenta, codexValidarEjecutor, installCli } from '@/data/agent-clis';
import { codexConCuenta, loginScript, serviceCopy } from '@/lib/inicio-sesion';
import { codexFaltaCuenta } from '@/lib/workshop-agents';
import { codexReadAsUpdate, mergeCodexUsage } from '@/lib/smo/agent-relief';
import { codexCirculo, codexVentana, ventanaNombre } from '@/lib/codex-uso';
import { check, done } from './helpers';

// === Una sola preparación para la terminal, Perfil y la terminal del proyecto ===
const prep = codexPreparar();
check(prep.startsWith(installCli('codex')) && prep.endsWith(codexValidarEjecutor()), 'preparar = instalar (versión y huella fijadas) y comprobar el ejecutor');
check(prep.includes(CLI.codex.sha256) && prep.includes(CLI.codex.extras[0].sha256) && prep.indexOf('codex-code-mode-host --help') > prep.lastIndexOf('install -m'), 'el ejecutor se comprueba después de instalar');
check(loginScript('codex').includes(prep) && loginScript('codex').endsWith('codex login --device-auth'), 'Perfil usa la misma preparación y solo asocia la cuenta');
check(CODEX_COMMAND.startsWith(prep) && cliCommand('codex', '/w', 'edits').startsWith(prep), 'la terminal y la del proyecto, también');
check(!cliCommand('opencode', '/w', 'edits').includes('login status') && !cliCommand('agy', '/w', 'edits').includes('login status'), 'los otros agentes no cambian');
check(!CODEX_SIN_CUENTA.includes("'") && CODEX_SIN_CUENTA.includes(CODEX_ASOCIAR), 'el aviso cabe en un echo y dice dónde asociar la cuenta');
// Spec 002: la app y la terminal tienen cada una su cuenta; el aviso ya no dice que comparten una, y el del Taller dice cuál falta.
check(!CODEX_SIN_CUENTA.includes('misma cuenta') && codexSinCuenta('terminal').includes('de la terminal') && codexSinCuenta('app').includes('de la app'), 'el aviso dice qué cuenta falta y no que la comparten');

// === La orden de verdad, con un `codex` y un ejecutor de mentira ===
const dir = mkdtempSync(join(tmpdir(), 'codex-falso-'));
try {
  const log = join(dir, 'llamadas.txt');
  writeFileSync(
    join(dir, 'codex'),
    `#!/bin/sh\necho "[$*]" >> "${log}"\nif [ "$1 $2" = "login status" ]; then\n  if [ -f "${dir}/con-cuenta" ]; then echo "Logged in using ChatGPT"; exit 0; fi\n  echo "Not logged in"; exit 1\nfi\nexit 0\n`,
  );
  chmodSync(join(dir, 'codex'), 0o755);
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH ?? '/usr/bin:/bin'}` };
  const run = (script: string) => spawnSync('sh', ['-c', script], { env, encoding: 'utf8' });
  const calls = () => readFileSync(log, 'utf8').trim().split('\n');

  writeFileSync(log, '');
  const sin = run(codexSiHayCuenta('codex'));
  check(sin.stdout.trim() === CODEX_SIN_CUENTA && calls().join(' ') === '[login status]', 'sin cuenta: dice dónde asociarla y no abre Codex');

  writeFileSync(join(dir, 'con-cuenta'), '');
  writeFileSync(log, '');
  const con = run(codexSiHayCuenta('codex -s read-only -a never'));
  check(con.status === 0 && con.stdout.trim() === '' && calls().join(' ') === '[login status] [-s read-only -a never]', 'con cuenta: abre Codex con su acceso');

  writeFileSync(join(dir, 'codex-code-mode-host'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(dir, 'codex-code-mode-host'), 0o755);
  check(run(codexValidarEjecutor()).status === 0, 'ejecutor que arranca: sigue');
  writeFileSync(join(dir, 'codex-code-mode-host'), '#!/bin/sh\nexit 1\n');
  const roto = run(`${codexValidarEjecutor()} && echo SIGUIO`);
  check(roto.status !== 0 && roto.stdout.includes('no arranca') && !roto.stdout.includes('SIGUIO'), 'ejecutor roto: lo dice y no abre Codex');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
for (const script of [CODEX_COMMAND, cliCommand('codex', "/workspace/repos/a b's", 'full'), loginScript('codex')]) {
  let ok = true;
  try {
    execFileSync('sh', ['-n', '-c', script]);
  } catch {
    ok = false;
  }
  check(ok && !script.includes('\n'), 'cada orden es una línea que la shell puede leer');
}

// === `codex login status` (salidas reales) ===
check(codexConCuenta('Logged in using ChatGPT\n'), 'con cuenta de ChatGPT');
check(codexConCuenta('Logged in using an API key - sk-proj-***ABCD'), 'con clave de API');
check(codexConCuenta('0\nLogged in using ChatGPT'), 'con el código de salida delante (linuxRun)');
check(codexConCuenta('\u001b[32mLogged in\u001b[0m using ChatGPT'), 'con colores');
check(!codexConCuenta('Not logged in') && !codexConCuenta('1\nWARNING: proceeding, even though we could not create PATH aliases\nNot logged in') && !codexConCuenta(''), 'sin cuenta o sin respuesta');

// === Perfil: Codex instalado solo ofrece asociar la cuenta ===
check(serviceCopy('codex', { state: 'no' }).action === 'Asociar cuenta' && serviceCopy('codex', { state: 'no' }).line.startsWith('Instalado'), 'instalado sin cuenta: «Asociar cuenta»');
check(serviceCopy('codex', { state: 'falta' }).action === 'Instalar y asociar cuenta' && serviceCopy('codex', { state: 'falta' }).line.includes('terminal'), 'sin instalar: se instala una sola vez, aquí o en la terminal');
check(serviceCopy('codex', { state: 'ok' }).action === 'Asociar otra cuenta' && serviceCopy('codex', { state: 'ok' }).line.includes('Taller'), 'con cuenta: la usan el Taller y el chat general (la terminal tiene la suya, spec 002)');
check(serviceCopy('github', { state: 'ok', who: 'usuario-de-ejemplo' }).line === '✓ Conectado como usuario-de-ejemplo' && serviceCopy('claude', { state: 'falta' }).action === 'Iniciar sesión' && serviceCopy('github', undefined).line === 'Mirando…', 'GitHub y Claude siguen igual');

// === El Taller pregunta la cuenta antes del turno (`account/read`) ===
check(codexFaltaCuenta({ account: null, userId: null, requiresOpenaiAuth: true, workspaceRouting: null }), 'sin cuenta (respuesta real): se avisa al instante');
check(!codexFaltaCuenta({ account: { type: 'chatgpt', email: null, planType: 'plus', workspaceName: null }, userId: null, requiresOpenaiAuth: true }), 'con cuenta de ChatGPT: sigue');
check(!codexFaltaCuenta({ account: null, requiresOpenaiAuth: false }) && !codexFaltaCuenta(null) && !codexFaltaCuenta(undefined) && !codexFaltaCuenta('x'), 'un proveedor sin cuenta de OpenAI, o una respuesta rara, no bloquea');
const store = readFileSync('src/store/agent.ts', 'utf8');
const ensure = store.slice(store.indexOf('const codexEnsure ='), store.indexOf('const applyCodexLimits ='));
check(ensure.indexOf("codexCall('initialize'") < ensure.indexOf("codexCall('account/read'") && ensure.includes('throw new Error(codexSinCuenta(codexSlot))') && ensure.includes('agentStop(state.id)'), 'codexEnsure: sin cuenta, cierra el servidor y lo dice');

// === Uso del plan: `account/rateLimits/read` como el aviso de siempre ===
const now = Date.UTC(2026, 10, 14, 13, 5);
const h = (n: number) => Math.floor(now / 1000) + n * 3600;
const leido = {
  ordinaryUsageAllowed: true,
  rateLimits: { limitId: 'codex_otro_modelo', primary: { usedPercent: 99, windowDurationMins: 300, resetsAt: h(1) }, secondary: null },
  rateLimitsByLimitId: { codex: { limitId: 'codex', primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: h(2) }, secondary: { usedPercent: 12, windowDurationMins: 10080, resetsAt: h(100) }, rateLimitReachedType: null } },
  rateLimitResetCredits: null,
  accountId: null,
  rateLimitUpsell: null,
};
const uso = mergeCodexUsage(null, codexReadAsUpdate(leido), now);
check(uso?.primary?.percent === 40 && uso.primary.mins === 300 && uso.secondary?.weekly === true && uso.secondary.mins === 10080, 'se toma el cupo «codex» aunque el general sea de otro modelo');
const solo = mergeCodexUsage(null, codexReadAsUpdate({ rateLimits: { limitId: 'codex', primary: { usedPercent: 7, windowDurationMins: 300, resetsAt: h(1) } }, rateLimitsByLimitId: null }), now);
check(solo?.primary?.percent === 7, 'sin la lista por cupo, vale el general');
check(codexReadAsUpdate(null) === null && codexReadAsUpdate({}) === null && mergeCodexUsage(uso, codexReadAsUpdate({}), now) === uso, 'una respuesta vacía no cambia nada');

// === El círculo y su detalle ===
const c = codexCirculo(uso, null, now);
check(c.percent === 40 && c.principal?.percent === 40 && c.segunda?.percent === 12 && c.agotadoHasta === null, 'el círculo marca la ventana principal');
const tarde = now + 3 * 3600_000;
check(codexCirculo(uso, null, tarde).percent === 0 && codexCirculo(uso, null, tarde).principal?.resetsAt === null && codexCirculo(uso, null, tarde).segunda?.percent === 12, 'una ventana ya reiniciada vale cero');
check(codexCirculo(uso, now + 3600_000, now).percent === 100 && codexCirculo(uso, now + 3600_000, now).agotadoHasta === now + 3600_000, 'si consta sin cupo, el círculo va lleno');
check(codexCirculo(uso, now - 1, now).agotadoHasta === null && codexCirculo(null, undefined, now).percent === 0 && codexCirculo(null, undefined, now).principal === null, 'lo que ya volvió o nunca se supo');
check(codexVentana(undefined, now) === null, 'sin ventana');
check(ventanaNombre(uso!.primary!, 'principal') === 'Ventana de 5 horas' && ventanaNombre(uso!.secondary!, 'segunda') === 'Semana', 'nombres por lo que dura cada ventana');
check(ventanaNombre({ percent: 1, resetsAt: null, weekly: false, mins: 1440 }, 'principal') === 'Día' && ventanaNombre({ percent: 1, resetsAt: null, weekly: false, mins: 90 }, 'principal') === 'Ventana de 90 minutos', 'otras duraciones');
check(ventanaNombre({ percent: 1, resetsAt: null, weekly: false }, 'principal') === 'Ventana principal' && ventanaNombre({ percent: 1, resetsAt: null, weekly: false, mins: null }, 'segunda') === 'Segunda ventana', 'un uso guardado antes (sin duración)');

// === Dónde se ve ===
const taller = readFileSync('src/app/taller-chat.tsx', 'utf8');
check(/agent === 'codex' \? \(\s*<Pressable onPress=\{\(\) => \{ setCodexUsageOpen\(true\); void useAgent\.getState\(\)\.refreshCodexUsage\(share\); \}\}/.test(taller) && taller.includes('<CodexUsageSheet open={codexUsageOpen}'), 'el Taller enseña el círculo de Codex y al tocarlo pide la cifra de ahora');
const terminal = readFileSync('src/app/terminal/[kind].tsx', 'utf8');
check(terminal.includes("label: 'Codex', onPress: () => void openCodex()") && terminal.includes("router.push('/inicio-sesion')") && terminal.includes('codexConCuenta'), 'el botón «Codex» de la terminal mira la cuenta y manda a Perfil');
done();
