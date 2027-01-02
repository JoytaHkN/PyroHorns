// P108 (fase 1 del plan de paridad): los procesos del escritorio. El puente manda cada orden al núcleo y escucha sus eventos.
import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

const llamadas: { op: string; args: Record<string, unknown>; modo: 'sync' | 'async' }[] = [];
let sistema = 'linux';
const oyentes: Record<string, (e: unknown) => void> = {};
const quitados: string[] = [];
(globalThis as { pyrohornsDesktop?: unknown }).pyrohornsDesktop = {
  paths: { document: 'file:///d', cache: 'file:///c', bundle: 'file:///b' },
  fsSync: (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args, modo: 'sync' });
    if (op === 'opencode_info') return { os: sistema, installed: false };
    if (op === 'agent_running') return true;
    if (op === 'agent_send' || op === 'agent_send_raw') return true;
    return null;
  },
  fsAsync: async (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args, modo: 'async' });
    return op === 'proc_run' ? 'salida' : null;
  },
  onEvent: (name: string, cb: (e: unknown) => void) => {
    oyentes[name] = cb;
    return () => void quitados.push(name);
  },
};

void (async () => {
  const t = await import('../modules/pyrohorns-llama/src/terminal');
  check((await t.linuxRun('echo hola', false, 5)) === 'salida' && llamadas.some((l) => l.op === 'proc_run' && l.args.script === 'echo hola' && l.args.seconds === 5), 'linuxRun corre la orden en el núcleo');
  await t.agentStart('claude', 'claude -p', false);
  check(llamadas.some((l) => l.op === 'agent_start' && l.args.id === 'claude' && l.args.script === 'claude -p'), 'agentStart arranca el proceso');
  check(t.agentSend('claude', 'hola') && llamadas.some((l) => l.op === 'agent_send' && l.args.text === 'hola'), 'agentSend manda la línea');
  check(t.agentSendRaw('claude', 'x') && t.agentRunning('claude'), 'raw y running');
  t.agentStop('claude');
  check(llamadas.some((l) => l.op === 'agent_stop'), 'agentStop');
  const vistos: unknown[] = [];
  const oy = t.addAgentListener((e) => vistos.push(e));
  oyentes['pyro-agent']?.({ id: 'claude', line: 'hola' });
  oy.remove();
  check(vistos.length === 1 && quitados.includes('pyro-agent'), 'los eventos llegan y se puede dejar de escuchar');
  await t.ptyOpen('t1', { cols: 100, rows: 30 });
  await t.ptyWrite('t1', 'ls\r');
  await t.ptyResize('t1', 120, 40);
  await t.ptyClose('t1');
  check(['pty_open', 'pty_write', 'pty_resize', 'pty_close'].every((o) => llamadas.some((l) => l.op === o)), 'la terminal PTY usa sus cuatro operaciones');
  t.addPtyListener(() => {}).remove();
  check(quitados.includes('pyro-pty'), 'eventos de la terminal');

  sistema = 'windows';
  let fallo = '';
  await t.linuxRun('x', false, 1).catch((e: Error) => void (fallo = e.message));
  check(/Linux y macOS/.test(fallo), 'en Windows no hay procesos y lo dice');
  check(t.agentRunning('claude') === false && t.agentSend('claude', 'x') === false, 'en Windows nada responde como vivo');

  const rs = readFileSync('desktop-tauri/src/archivos.rs', 'utf8');
  check(['proc_run', 'agent_start', 'agent_send', 'agent_stop', 'pty_open', 'pty_close'].every((o) => rs.includes(`"${o}"`)), 'archivos.rs despacha las operaciones');
  const p = readFileSync('desktop-tauri/src/procesos.rs', 'utf8');
  check(p.includes('process_group(0)') && p.includes('"-KILL"'), 'detener mata también a los hijos');
  done();
})();
