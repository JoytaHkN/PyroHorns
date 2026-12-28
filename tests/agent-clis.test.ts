import { execFileSync } from 'node:child_process';
import { CLI, CODEX_COMMAND, CODEX_SIN_CUENTA, cliCommand, installCli } from '@/data/agent-clis';
import { check, done } from './helpers';

check(cliCommand('agy', '/w', 'full').endsWith('agy --mode plan'), 'Antigravity solo planifica');
for (const id of ['codex', 'opencode', 'agy'] as const) {
  const script = cliCommand(id, "/workspace/repos/a b's", 'edits');
  let ok = true;
  try {
    execFileSync('sh', ['-n', '-c', script]);
  } catch {
    ok = false;
  }
  check(ok, `${id}: la orden se puede leer en la shell`);
  const install = installCli(id);
  check(/^[0-9a-f]{64}$/.test(CLI[id].sha256) && install.indexOf('sha256sum -c') < install.indexOf('install -m'), `${id}: la huella se comprueba antes de instalar (S12-C)`);
}
check(cliCommand('codex', '/w', 'full').includes('then codex --dangerously-bypass-approvals-and-sandbox; else') && cliCommand('codex', '/w', 'plan').includes('then codex -s read-only -a never; else'), 'acceso de Codex (abre solo con cuenta)');
let codexCmdOk = true;
try {
  execFileSync('sh', ['-n', '-c', CODEX_COMMAND]);
} catch {
  codexCmdOk = false;
}
check(
  codexCmdOk &&
    !CODEX_COMMAND.includes('\n') &&
    CODEX_COMMAND.endsWith('then codex; else echo \'' + CODEX_SIN_CUENTA + '\'; fi') &&
    CODEX_COMMAND.includes('/usr/local/bin/codex-code-mode-host') &&
    CODEX_COMMAND.includes(CLI.codex.extras[0].sha256) &&
    CODEX_COMMAND.indexOf('sha256sum -c') < CODEX_COMMAND.indexOf('install -m'),
  'CODEX_COMMAND es una línea válida que comprueba las huellas, instala codex-code-mode-host y abre codex solo si tiene cuenta',
);
done();
