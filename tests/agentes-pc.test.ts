// P108 (fase 2): Claude Code y Codex como programas del equipo. Versión y huella fijadas, guion de instalación seguro y estado.
import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

const llamadas: { op: string; args: Record<string, unknown> }[] = [];
let info = { os: 'linux', arch: 'x86_64', installed: false };
let agentes = { bin: '/h/.pyrohorns/agentes/bin', claude: false, codex: false, versions: { claude: '', codex: '' } };
(globalThis as { pyrohornsDesktop?: unknown }).pyrohornsDesktop = {
  paths: { document: 'file:///d', cache: 'file:///c', bundle: 'file:///b' },
  fsSync: (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args });
    if (op === 'opencode_info') return info;
    if (op === 'agentes_info') return agentes;
    return null;
  },
  fsAsync: async (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args });
    return 'listo';
  },
};

void (async () => {
  const d = await import('../src/data/agentes-pc');
  const a = await import('../src/lib/agentes-pc');
  const t = await import('../modules/pyrohorns-llama/src/terminal');
  const tp = await import('../src/lib/taller-pc');

  // Las huellas: 4 plataformas, y los tamaños correctos.
  for (const p of d.PLATAFORMAS) {
    const c = d.descargas('claude', p);
    check(c.length === 1 && c[0]!.hash === 'sha512' && /^[0-9a-f]{128}$/.test(c[0]!.huella) && c[0]!.url.startsWith('https://registry.npmjs.org/@anthropic-ai/claude-code-'), `Claude Code ${p}: sha512 y paquete oficial`);
    const x = d.descargas('codex', p);
    check(x.length === 2 && x.every((e) => e.hash === 'sha256' && /^[0-9a-f]{64}$/.test(e.huella) && e.url.startsWith('https://github.com/openai/codex/releases/download/rust-v0.175.0/')), `Codex ${p}: principal y ejecutor con sha256`);
    check(x.map((e) => e.como).join() === 'codex,codex-code-mode-host', `Codex ${p}: deja los dos programas`);
  }
  check(d.plataformaDe('linux', 'x86_64') === 'linux-x64' && d.plataformaDe('macos', 'aarch64') === 'darwin-arm64' && d.plataformaDe('windows', 'x86_64') === null && d.plataformaDe('linux', 'riscv64') === null, 'plataformas');
  // El pin de Codex del PC es el mismo del teléfono.
  const cli = readFileSync('src/data/agent-clis.ts', 'utf8');
  check(cli.includes(`version: '${d.VERSIONES_PC.codex}'`), 'Codex del PC = Codex del teléfono');
  check(cli.includes(d.descargas('codex', 'linux-arm64')[0]!.huella), 'misma huella que el teléfono (linux-arm64)');

  // El guion.
  const g = a.guionInstalarPc('codex', 'linux', 'x86_64');
  check(g.startsWith('set -e') && g.includes('$HOME/.pyrohorns/agentes/bin') && g.includes('hash_de sha256') && g.includes('no coincide: no se instala'), 'guion: comprueba la huella y se detiene');
  check(g.includes(d.descargas('codex', 'linux-x64')[0]!.huella) && g.includes('.codex-version'), 'guion: huella y versión');
  const gc = a.guionInstalarPc('claude', 'macos', 'aarch64');
  check(gc.includes('hash_de sha512') && gc.includes('package/claude') && gc.includes('shasum -a'), 'guion de Claude Code en macOS usa shasum');
  let fallo = '';
  try {
    a.guionInstalarPc('claude', 'windows', 'x86_64');
  } catch (e) {
    fallo = (e as Error).message;
  }
  check(/Linux y macOS/.test(fallo), 'Windows no tiene descarga');
  check(a.guionCuentaPc('codex') === 'codex login status' && a.guionEntrarPc('claude') === 'claude auth login', 'comandos de cuenta');

  // Estado y «listo» del Taller.
  check(!a.agenteInstaladoPc('claude') && !t.cliInstalled('claude') && !tp.tallerPcListo(), 'sin nada instalado');
  // El ejecutor de pruebas sustituye `@pyrohorns/llama/src/terminal` por un doble: lo del Taller se comprueba en el código.
  check(/cliInstalled\('claude'\) \|\| cliInstalled\('codex'\)/.test(readFileSync('src/lib/taller-pc.ts', 'utf8')), 'el Taller del PC está listo con Claude Code o Codex');
  agentes = { ...agentes, claude: true, versions: { claude: d.VERSIONES_PC.claude, codex: '' } };
  check(a.agenteInstaladoPc('claude') && t.cliInstalled('claude') && !t.cliInstalled('codex'), 'Claude Code instalado, Codex no');
  agentes = { ...agentes, versions: { claude: '0.0.1', codex: '' } };
  check(!a.agenteInstaladoPc('claude') && t.cliInstalled('claude'), 'una versión vieja no cuenta como la de la app, pero sí existe');
  await a.instalarAgentePc('codex');
  check(llamadas.some((l) => l.op === 'proc_run' && String(l.args.script).includes('codex-code-mode-host') && l.args.seconds === 900), 'instalar corre el guion en el núcleo');
  info = { os: 'windows', arch: 'x86_64', installed: false };
  check(a.estadoAgentesPc() === null && !t.cliInstalled('claude'), 'en Windows no hay agentes del equipo');

  const rs = readFileSync('desktop-tauri/src/procesos.rs', 'utf8');
  check(rs.includes('path_con_agentes') && rs.includes('"agentes_info"'), 'el núcleo pone la carpeta de agentes primero en el PATH');
  done();
})();
