import { execFileSync } from 'node:child_process';
import { CLAUDE_CODE_COMMAND, CLAUDE_KEY_FINGERPRINT } from '@/data/claude-code';
import { check, done } from './helpers';

check(CLAUDE_KEY_FINGERPRINT.length === 40 && CLAUDE_CODE_COMMAND.includes(`grep -q ':${CLAUDE_KEY_FINGERPRINT}:'`), 'comprueba la huella de la clave (S12-C)');
let valid = true;
try {
  execFileSync('sh', ['-n', '-c', CLAUDE_CODE_COMMAND]);
} catch {
  valid = false;
}
check(valid && !CLAUDE_CODE_COMMAND.includes('\n'), 'es una sola línea de shell bien escrita');
done();
