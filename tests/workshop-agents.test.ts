import { agyWorkshopEvents, codexApprovalItem, codexEnvelope, codexError, codexItemEvents, codexRequest, codexResult, openCodeToolEvent } from '@/lib/workshop-agents';
import { parseAgyLine, translateOpenCodeEvent } from '@/lib/local-agents';
import { check, done } from './helpers';

/* Codex: el sobre JSON-RPC. */
check(codexEnvelope('{"jsonrpc":"2.0","id":3,"result":{"ok":true}}')?.id === 3, 'sobre: una respuesta');
check(codexEnvelope('{"jsonrpc":"2.0","method":"turn/completed","params":{}}')?.method === 'turn/completed', 'sobre: un aviso');
check(codexEnvelope('no json') === null && codexEnvelope('[]') === null && codexEnvelope('"x"') === null, 'sobre: lo demás no es un mensaje');
check(JSON.parse(codexRequest(7, 'thread/start', { cwd: '/x' })).method === 'thread/start' && codexRequest(7, 'x').includes('"params":{}'), 'se escribe una petición');
check(JSON.parse(codexResult(7, { decision: 'accept' })).result.decision === 'accept', 'se responde');
check(JSON.parse(codexError(7, -32601, 'no')).error.code === -32601, 'se rechaza');

/* Codex: lo que se pinta. */
const delta = codexItemEvents('item/agentMessage/delta', { delta: 'Hola' });
check(delta.length === 1 && delta[0]!.kind === 'text' && delta[0]!.text === 'Hola', 'texto que llega a pedazos');
const message = codexItemEvents('item/completed', { item: { id: 'm1', type: 'agentMessage', text: 'Hola mundo' } });
check(message[0]?.kind === 'text' && message[0].replace === true && message[0].id === 'codex-text-m1', 'el mensaje final sustituye al flujo');
const command = codexItemEvents('item/completed', { item: { id: 'c1', type: 'commandExecution', status: 'completed', command: 'ls -la', aggregatedOutput: 'a.txt' } });
check(command[0]?.kind === 'tool' && command[0].name === 'bash' && command[0].status === 'done' && command[0].output === 'a.txt' && command[0].detail === 'ls -la', 'orden ejecutada');
const runningCommand = codexItemEvents('item/started', { item: { id: 'c2', type: 'commandExecution', status: 'inProgress', command: 'pwd' } });
check(runningCommand[0]?.kind === 'tool' && runningCommand[0].status === 'running', 'orden en curso');
const patch = codexItemEvents('item/completed', { item: { id: 'f1', type: 'fileChange', status: 'failed', changes: [{ path: 'a' }] } });
check(patch[0]?.kind === 'tool' && patch[0].name === 'patch' && patch[0].status === 'error', 'archivo cambiado (y su error)');
const mcp = codexItemEvents('item/completed', { item: { id: 't1', type: 'mcpToolCall', status: 'completed', tool: 'buscar', arguments: { q: 'x' }, result: { ok: 1 } } });
check(mcp[0]?.kind === 'tool' && mcp[0].name === 'buscar' && !!mcp[0].output, 'herramienta MCP');
check(codexItemEvents('item/completed', { item: { id: 'u1', type: 'userMessage', text: 'yo' } }).length === 0, 'el mensaje del usuario no se repite');
check(codexItemEvents('turn/completed', {}).some((e) => e.kind === 'idle'), 'el turno termina');
const retry = codexItemEvents('error', { error: { message: 'se cortó' }, willRetry: true });
check(retry.length === 1 && retry[0]!.kind === 'note', 'un reintento no termina el turno');
const fatal = codexItemEvents('error', { error: { message: 'falló' } });
check(fatal.some((e) => e.kind === 'note') && fatal.some((e) => e.kind === 'idle'), 'un error de verdad sí');

const approval = codexApprovalItem(9, 'item/commandExecution/requestApproval', { command: 'rm -rf x', threadId: 'h' });
check(approval?.kind === 'tool' && approval.status === 'ask' && approval.requestId === '9' && approval.detail === 'rm -rf x', 'permiso de orden');
check(codexApprovalItem('a', 'item/fileChange/requestApproval', { changes: [{ path: 'a' }] })?.name === 'patch', 'permiso de archivo');
check(codexApprovalItem(1, 'otra/cosa', {}) === null, 'lo que no es un permiso no se pinta');

/* Antigravity: sus líneas, ya como elementos del chat. */
const agyText = agyWorkshopEvents(parseAgyLine(JSON.stringify({ event: 'step_update', step_update: { step_type: 'agent_response', text_delta: 'Hola' } }))!);
check(agyText.length === 1 && agyText[0]!.kind === 'text', 'antigravity: texto');
const agyTool = agyWorkshopEvents(parseAgyLine(JSON.stringify({ event: 'step_update', step_update: { step_type: 'tool', step_index: 3, state: 'DONE', tool_info: { name: 'run', error: 'no pudo' } } }))!);
check(agyTool[0]?.kind === 'tool' && agyTool[0].id === 'agy-tool-3' && agyTool[0].status === 'error', 'antigravity: herramienta por su número');
const agyResult = agyWorkshopEvents(parseAgyLine(JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'fin' } }))!);
check(agyResult.some((e) => e.kind === 'idle'), 'antigravity: el turno termina');
const agyFailed = agyWorkshopEvents(parseAgyLine(JSON.stringify({ event: 'result', result: { status: 'ERROR', error: 'sin saldo' } }))!);
check(agyFailed.some((e) => e.kind === 'note' && e.text === 'sin saldo'), 'antigravity: el error se dice');

/* OpenCode: la herramienta. */
const ocRunning = translateOpenCodeEvent(JSON.stringify({ type: 'session.tool.called', data: { sessionID: 's', id: 't1', input: { command: 'ls' } } }), 's');
check(ocRunning?.type === 'tool' && ocRunning.tool.status === 'running' && JSON.stringify(ocRunning.tool.input) === '{"command":"ls"}', 'opencode: herramienta en curso');
const ocDone = translateOpenCodeEvent(JSON.stringify({ type: 'session.tool.success', data: { sessionID: 's', id: 't1', content: [{ type: 'text', text: 'hola' }, { type: 'image', url: 'x' }] } }), 's');
check(ocDone?.type === 'tool' && ocDone.tool.status === 'done' && ocDone.tool.output === 'hola', 'opencode: herramienta terminada (solo su texto)');
const ocFail = translateOpenCodeEvent(JSON.stringify({ type: 'session.tool.failed', data: { sessionID: 's', id: 't1', error: { message: 'falló' } } }), 's');
check(ocFail?.type === 'tool' && ocFail.tool.status === 'error' && ocFail.tool.error === 'falló', 'opencode: herramienta fallida');
const ocItem = openCodeToolEvent({ id: 't2', name: 'bash', status: 'done', input: { command: 'pwd' }, output: '/x' });
check(ocItem.kind === 'tool' && ocItem.detail.includes('pwd') && ocItem.output === '/x', 'opencode: la herramienta como tarjeta');

done();
