import { execFileSync } from 'node:child_process';
import { claudeCommand, sessionName } from '@/lib/workshop';
import { check, done } from './helpers';

const cmd = claudeCommand('/sdcard/IA/Proyectos/APK IA/PyroHorns', { access: 'edits', model: 'sonnet', effort: 'high' });
check(cmd.includes("cd '/sdcard/IA/Proyectos/APK IA/PyroHorns'") && cmd.includes('--permission-mode acceptEdits --model sonnet --effort high --continue'), 'proyecto, permiso, modelo y pensamiento');
check(!claudeCommand('/workspace/x', { access: 'ask' }).includes('--'  + 'permission-mode') && !cmd.includes('IS_SANDBOX'), '«Preguntar» es el modo normal');
check(claudeCommand('/workspace/x', { access: 'full' }).includes('IS_SANDBOX=1 claude --permission-mode bypassPermissions'), 'acceso total');
const odd = claudeCommand("/workspace/o'brien; rm -rf x", { access: 'ask' });
let parts = '';
try {
  parts = execFileSync('sh', ['-c', `cd() { printf %s "$1"; return 1; }; ${odd}`], { encoding: 'utf8' });
} catch (e) {
  parts = String((e as { stdout?: string }).stdout ?? '');
}
check(parts === "/workspace/o'brien; rm -rf x", 'un nombre raro no se ejecuta como orden');
check(sessionName('/workspace/repos/and-code') !== sessionName('/workspace/repos/Agora'), 'una sesión por proyecto');
done();
