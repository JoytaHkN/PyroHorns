import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CloudAgentError, gate, runCloudAgent, runTool, toolsFor, type AgentFetch, type Shell, type WireMsg } from '@/lib/cloud-agent';
import { check, done } from './helpers';

const dir = mkdtempSync(join(tmpdir(), "pyro o'agente-"));
const outside = mkdtempSync(join(tmpdir(), 'pyro-fuera-'));
writeFileSync(join(dir, 'a.txt'), 'uno\ndos ñandú\n');
writeFileSync(join(outside, 'secreto'), 'no');
symlinkSync(outside, join(dir, 'salida'));
const shell: Shell = async (script) => {
  const r = spawnSync('sh', ['-c', script], { encoding: 'utf8' });
  return { code: r.status ?? 1, output: `${r.stdout}${r.stderr}` };
};
const fails = async (p: Promise<unknown>) => p.then(() => false, () => true);

check((await runTool('read_file', { path: 'a.txt' }, dir, shell)) === 'uno\ndos ñandú\n', 'lee un archivo');
check((await runTool('search', { query: 'dos' }, dir, shell)).includes('a.txt:2'), 'busca');
await runTool('edit_file', { path: 'a.txt', old_text: 'ñandú', new_text: "canción 'x' $HOME" }, dir, shell);
check(readFileSync(join(dir, 'a.txt'), 'utf8') === "uno\ndos canción 'x' $HOME\n", 'edita sin estropear tildes ni comillas');
const big = 'línea de prueba ✓\n'.repeat(8000);
await runTool('write_file', { path: 'sub/grande.txt', content: big }, dir, shell);
check(readFileSync(join(dir, 'sub/grande.txt'), 'utf8') === big, 'escribe un archivo grande en partes');
writeFileSync(join(dir, 'largo.txt'), `marca\n${big}`);
await runTool('edit_file', { path: 'largo.txt', old_text: 'marca\n', new_text: 'fin\n' }, dir, shell);
check(readFileSync(join(dir, 'largo.txt'), 'utf8') === `fin\n${big}`, 'edita un archivo más largo que la salida del puente');
check(await fails(runTool('read_file', { path: '../x' }, dir, shell)), 'no sale con ..');
check(await fails(runTool('read_file', { path: '/etc/passwd' }, dir, shell)), 'no admite rutas de fuera');
check(await fails(runTool('read_file', { path: 'salida/secreto' }, dir, shell)), 'no sale por un enlace');
check(toolsFor('plan').length === 3 && gate('plan', 'write_file') === 'no', 'solo plan no cambia nada');
check(gate('ask', 'write_file') === 'ask' && gate('edits', 'write_file') === 'auto' && gate('edits', 'run_command') === 'ask' && gate('full', 'run_command') === 'auto', 'niveles de acceso');

const sse = (deltas: unknown[]) => {
  const text = `${deltas.map((delta) => `data: ${JSON.stringify({ choices: [{ delta }] })}`).join('\n')}\ndata: [DONE]\n`;
  return new ReadableStream<Uint8Array>({ start: (c) => (c.enqueue(new TextEncoder().encode(text)), c.close()) });
};
const turns = [
  [
    { tool_calls: [{ index: 0, id: 'c1', extra_content: { firma: 1 }, function: { name: 'read_file', arguments: '{"path":' } }] },
    { tool_calls: [{ index: 0, function: { arguments: '"a.txt"}' } }, { index: 1, id: 'c2', function: { name: 'write_file', arguments: '{"path":"b.txt","content":"hola"}' } }] },
  ],
  [{ content: 'Listo.' }],
];
const bodies: { messages: WireMsg[] }[] = [];
const fetcher: AgentFetch = async (_url, init) => {
  bodies.push(JSON.parse(init.body));
  return { ok: true, status: 200, body: sse(turns[bodies.length - 1]!), text: async () => '' };
};
const messages: WireMsg[] = [{ role: 'user', content: 'mira' }];
const cards: string[] = [];
let said = '';
await runCloudAgent({
  url: 'x', providerId: 'deepseek', providerName: 'D', apiModel: 'm', key: 'k', access: 'ask', directory: dir, messages, fetcher, shell,
  sink: { text: (t) => (said += t), reasoning: () => {}, note: () => {}, tool: (c) => cards.push(`${c.name}:${c.status}`), permission: async () => false },
});
check(said === 'Listo.' && bodies.length === 2, 'sigue hasta la respuesta final');
check(cards.join() === 'read_file:running,read_file:done,write_file:ask,write_file:denied', 'muestra las tarjetas y respeta el «no»');
const second = bodies[1]!.messages;
check(second[2]!.tool_calls!.length === 2 && JSON.stringify(second[2]).includes('"firma":1') && second[3]!.tool_call_id === 'c1' && second[3]!.content!.startsWith('uno'), 'devuelve llamadas y resultados a la API');
check(messages.at(-1)!.content === 'Listo.', 'la conversación queda guardada');

const rejected: AgentFetch = async () => ({ ok: false, status: 400, body: null, text: async () => 'tools not supported' });
let rejectedErr: unknown = null;
try {
  await runCloudAgent({ url: 'x', providerId: 'p', providerName: 'P', apiModel: 'm', key: null, access: 'full', directory: dir, messages: [], fetcher: rejected, shell, sink: { text() {}, reasoning() {}, tool() {}, note() {}, permission: async () => true } });
} catch (e) {
  rejectedErr = e;
}
check(rejectedErr instanceof CloudAgentError && rejectedErr.noTools === true && rejectedErr.status === 400, 'avisa si el modelo no usa herramientas y guarda código');

let pollCalls = 0;
let pollErr: unknown = null;
const pollFetch: AgentFetch = async () => {
  pollCalls++;
  return { ok: true, status: 200, body: sse([]), text: async () => '' };
};
try {
  await runCloudAgent({
    url: 'x', providerId: 'pollinations', providerName: 'Pollinations', apiModel: 'openai', key: null, access: 'full', directory: dir,
    messages: [{ role: 'user', content: 'a'.repeat(16_000) }], fetcher: pollFetch, shell,
    sink: { text() {}, reasoning() {}, tool() {}, note() {}, permission: async () => true },
  });
} catch (e) {
  pollErr = e;
}
check(pollCalls === 0 && pollErr instanceof CloudAgentError && pollErr.status === 413, 'Pollinations sin clave corta antes de enviar si pasa de 16 000 caracteres');
rmSync(dir, { recursive: true, force: true });
rmSync(outside, { recursive: true, force: true });
done();
