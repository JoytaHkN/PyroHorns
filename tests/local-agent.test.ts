import type { AgentSink, ToolStatus } from '@/lib/cloud-agent';
import { toolsFor } from '@/lib/cloud-agent';
import { BUDGET_CHARS, MAX_RETRIES, RESULT_MARK, fitBudget, localSystemPrompt, makeStreamer, parseLocalReply, runLocalAgent, type LocalMsg } from '@/lib/local-agent';
import { check, done } from './helpers';

const tools = toolsFor('full', true);
const call = (name: string, args: object) => `<tool_call>{"name":"${name}","arguments":${JSON.stringify(args)}}</tool_call>`;

// Analizador tolerante.
const a = parseLocalReply(`Voy a mirar.\n${call('read_file', { path: 'a.js' })}`, tools);
check(a.kind === 'call' && a.call.name === 'read_file' && a.call.args.path === 'a.js' && a.before === 'Voy a mirar.', 'llamada con etiqueta y texto previo');
check(parseLocalReply('<tool_call>{"name":"list_files","arguments":{}}', tools).kind === 'call', 'etiqueta sin cierre');
check(parseLocalReply('```json\n{"name":"search","arguments":{"query":"x"}}\n```', tools).kind === 'call', 'bloque json');
check(parseLocalReply('{"name":"graph_query","arguments":{"question":"¿qué usa A?"}}', tools).kind === 'call', 'objeto suelto');
check(parseLocalReply('<tool_call>{"name":"read_file","arguments":"{\\"path\\":\\"b.js\\"}"}</tool_call>', tools).kind === 'call', 'argumentos como cadena');
check(parseLocalReply('<tool_call>{"name":"search","parameters":{"query":"z"}}</tool_call>', tools).kind === 'call', '«parameters» vale como «arguments»');
const nested = parseLocalReply(call('write_file', { path: 'a.txt', content: 'x {y} "z" }' }), tools);
check(nested.kind === 'call' && nested.call.args.content === 'x {y} "z" }', 'llaves y comillas dentro del contenido');
check(parseLocalReply('Los archivos son a.js y b.js.', tools).kind === 'text', 'una respuesta normal no es llamada');
check(parseLocalReply('Usa {llaves} en JS', tools).kind === 'text', 'llaves en prosa no son llamada');
const bad1 = parseLocalReply('<tool_call>{"name":"read_file","arguments":{"path":</tool_call>', tools);
check(bad1.kind === 'bad', 'JSON cortado es mal formado');
check(parseLocalReply(call('inventada', {}), tools).kind === 'bad', 'herramienta que no existe');
check(parseLocalReply(call('read_file', {}), tools).kind === 'bad', 'faltan argumentos');
check(parseLocalReply(call('edit_file', { path: 'a' }), toolsFor('plan')).kind === 'bad', 'en solo plan no existen las de escritura');

// Instrucción: corta y con las herramientas del nivel.
const prompt = localSystemPrompt('/p', 'plan', false);
check(prompt.includes('read_file') && !prompt.includes('write_file') && !prompt.includes('graph_query'), 'la instrucción sigue el nivel de acceso');
check(localSystemPrompt('/p', 'full', true).includes('graph_query'), 'con mapa menciona graph_query');
check(localSystemPrompt('/p', 'full', true).length < 3500, 'instrucción corta (< ~1000 tokens)');

// Presupuesto.
const big = (n: number): LocalMsg => ({ role: 'user', content: `${RESULT_MARK}\n${'x'.repeat(n)}` });
const convo: LocalMsg[] = [{ role: 'user', content: 'pedido' }, { role: 'assistant', content: 'a' }, big(9000), { role: 'assistant', content: 'b' }, big(9000), { role: 'assistant', content: 'c' }, { role: 'user', content: 'último' }];
const fit = fitBudget(convo);
check(fit.reduce((n, m) => n + m.content.length, 0) <= BUDGET_CHARS, 'la conversación cabe en el presupuesto');
check(fit[0]!.content === 'pedido' && fit[fit.length - 1]!.content === 'último', 'se conservan el pedido y lo último');
check(convo[2]!.content.length > 9000, 'no modifica la conversación original');

// Streamer: lo que parece llamada no se muestra.
const shown: string[] = [];
const st = makeStreamer((c) => shown.push(c));
for (const p of ['<tool', '_call>{"na', 'me":"x"}']) st.push(p);
st.flush(true);
check(shown.join('') === '', 'una llamada no se emite al panel');
const shown2: string[] = [];
const st2 = makeStreamer((c) => shown2.push(c));
for (const p of ['Hola', ', ', 'mundo']) st2.push(p);
st2.flush(false);
check(shown2.join('') === 'Hola, mundo', 'una respuesta normal sí');
const shown3: string[] = [];
const st3 = makeStreamer((c) => shown3.push(c));
st3.push('{a');
st3.flush(false);
check(shown3.join('') === '{a', 'lo retenido que no era llamada se entrega al final');

// Bucle completo con un modelo guionado.
interface Run { sink: AgentSink; cards: { name: string; status: ToolStatus; output?: string }[]; text: string; notes: string[]; asked: string[] }
function harness(allow = true): Run {
  const r: Run = { cards: [], text: '', notes: [], asked: [], sink: null as unknown as AgentSink };
  r.sink = {
    text: (c) => { r.text += c; },
    reasoning: () => {},
    tool: (card) => { r.cards.push({ name: card.name, status: card.status, ...(card.output !== undefined ? { output: card.output } : {}) }); if (card.status === 'ask') r.asked.push(card.id); },
    permission: async () => allow,
    note: (n) => { r.notes.push(n); },
  };
  return r;
}
const script = (replies: string[]) => { let i = 0; return async (_m: LocalMsg[], _s: AbortSignal | undefined, on: (c: string) => void) => { const t = replies[Math.min(i++, replies.length - 1)]!; on(t); return t; }; };
const ran: string[] = [];
const shell = async (s: string) => { ran.push(s); return { code: 0, output: 'src/a.js\nsrc/b.js' }; };

const r1 = harness();
const m1: LocalMsg[] = [{ role: 'user', content: 'qué hay' }];
await runLocalAgent({ access: 'full', directory: '/p', messages: m1, generate: script([call('list_files', {}), 'Hay a.js y b.js.']), shell, sink: r1.sink });
check(r1.cards.some((c) => c.name === 'list_files' && c.status === 'done') && r1.text.includes('Hay a.js y b.js.') && !r1.text.includes('tool_call'), 'llama una herramienta y responde');
check(m1[m1.length - 1]!.role === 'assistant' && m1.some((m) => m.content.startsWith(RESULT_MARK)), 'el resultado entra a la conversación');

// Reintento ante una llamada mal formada.
const r2 = harness();
await runLocalAgent({ access: 'full', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script(['<tool_call>{"name":"read_file",', call('list_files', {}), 'listo']), shell, sink: r2.sink });
check(r2.text.includes('listo') && r2.cards.some((c) => c.name === 'list_files'), 'se recupera tras una llamada mal formada');
// Se rinde tras demasiados fallos.
const r3 = harness();
await runLocalAgent({ access: 'full', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script(['<tool_call>{"name":']), shell, sink: r3.sink });
check(r3.notes.length === 1 && MAX_RETRIES === 2, 'avisa y para si no logra formar la llamada');
// Guarda contra bucles.
const r4 = harness();
await runLocalAgent({ access: 'full', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script([call('list_files', {})]), shell, sink: r4.sink });
check(r4.cards.filter((c) => c.status === 'done').length === 2 && r4.notes[0]?.includes('repitió'), 'corta la misma acción repetida');

// Niveles de acceso y permisos.
ran.length = 0;
const r5 = harness();
await runLocalAgent({ access: 'plan', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script([call('run_command', { command: 'rm -rf /' }), 'no puedo']), shell, sink: r5.sink });
check(!ran.some((s) => s.includes('rm -rf')), 'en solo plan no ejecuta órdenes');
const r6 = harness(true);
await runLocalAgent({ access: 'ask', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script([call('write_file', { path: 'n.txt', content: 'hola' }), 'hecho']), shell, sink: r6.sink });
check(r6.asked.length === 1 && r6.cards.some((c) => c.name === 'write_file' && c.status === 'done'), 'en «Preguntar» pide permiso y, si se da, escribe');
const r7 = harness(false);
ran.length = 0;
await runLocalAgent({ access: 'ask', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script([call('write_file', { path: 'n.txt', content: 'hola' }), 'no se pudo']), shell, sink: r7.sink });
check(r7.cards.some((c) => c.status === 'denied') && ran.length === 0, 'si se niega, no se escribe nada');

// Cancelación.
const ctrl = new AbortController();
ctrl.abort();
let aborted = false;
await runLocalAgent({ access: 'full', directory: '/p', messages: [{ role: 'user', content: 'x' }], generate: script(['hola']), shell, sink: harness().sink, signal: ctrl.signal }).catch((e: Error) => { aborted = e.name === 'AbortError'; });
check(aborted, 'detener corta el bucle');

// Mapa del proyecto.
ran.length = 0;
await runLocalAgent({ access: 'full', directory: '/p', graph: true, messages: [{ role: 'user', content: 'x' }], generate: script([call('graph_query', { question: 'qué usa A' }), 'ok']), shell, sink: harness().sink });
check(ran.some((s) => s.includes('graphify query')), 'graph_query llega a graphify query');
done();
