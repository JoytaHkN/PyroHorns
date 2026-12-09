// Formas tomadas de una ejecución real de la CLI (2026-12-08).
import { execFileSync } from 'node:child_process';
import { agentScript, applyLine, emptyAgent, permissionLine, userLine, type AgentState } from '@/lib/agent-chat';
import { check, done } from './helpers';

const lines = [
  { type: 'system', subtype: 'init', session_id: 'abc-1' },
  { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Write', input: { file_path: '/x/a.txt', content: 'hola' } }] } },
  { type: 'control_request', request_id: 'r1', request: { subtype: 'can_use_tool', tool_name: 'Write', tool_use_id: 't1', input: { file_path: '/x/a.txt', content: 'hola' } } },
];
let s: AgentState = { ...emptyAgent, busy: true };
for (const l of lines) s = applyLine(s, JSON.stringify(l));
const card = s.items[0];
check(s.sessionId === 'abc-1' && s.items.length === 1 && card?.kind === 'tool' && card.status === 'ask' && card.requestId === 'r1' && card.detail === '/x/a.txt', 'la herramienta espera aprobación');
for (const l of [
  { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'File created' }] } },
  { type: 'assistant', message: { content: [{ type: 'text', text: 'Listo.' }] } },
  { type: 'result', subtype: 'success', is_error: false, session_id: 'abc-1' },
]) s = applyLine(s, JSON.stringify(l));
check(!s.busy && s.items.length === 2 && s.items[0]!.kind === 'tool' && (s.items[0] as { status: string }).status === 'done' && s.items[1]!.kind === 'text', 'resultado, texto y fin del turno');
check(applyLine(s, 'no es json') === s && applyLine(s, '{"type":"rate_limit_event"}') === s, 'lo desconocido no cambia nada');
const allow = JSON.parse(permissionLine('r1', true, { a: 1 }));
const deny = JSON.parse(permissionLine('r1', false, {}));
check(allow.response.request_id === 'r1' && allow.response.response.behavior === 'allow' && allow.response.response.updatedInput.a === 1 && deny.response.response.behavior === 'deny', 'respuesta de permiso');
check(!userLine('dos\nlíneas').includes('\n'), 'un mensaje es una sola línea');
const script = agentScript("/sdcard/IA/Proyectos/APK IA/o'x", { access: 'edits', model: 'sonnet', effort: 'high' }, 'abc-1');
check(script.includes('--permission-prompt-tool stdio --permission-mode acceptEdits --model sonnet --effort high --resume abc-1') && !agentScript('/x', { access: 'ask' }, 'a;rm').includes('--resume'), 'opciones y sesión seguras');
execFileSync('sh', ['-n', '-c', script]);
{
  // Cambiar acceso, modelo o pensamiento a mitad de la conversación: otro comando, la misma conversación.
  const a = agentScript('/workspace/repos/x', { access: 'ask' }, 'sesion-1');
  const b = agentScript('/workspace/repos/x', { access: 'full', model: 'opus', effort: 'high' }, 'sesion-1');
  check(a.includes('--resume sesion-1') && b.includes('--resume sesion-1'), 'retoma la misma conversación');
  check(!a.includes('--model') && b.includes('--model opus') && b.includes('--effort high') && b.includes('bypassPermissions') && a !== b, 'las opciones nuevas llegan al comando');
}
done();
