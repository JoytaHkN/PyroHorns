// Spec 002, corrección B (P026, aprobada el 2026-12-30): Claude Code en el chat general con la suscripción del usuario (Cuenta 1 o 2).
// La orden, la lectura de su salida (con pedazos), el aviso sin sesión y un turno de verdad contra un Debian simulado.
import { CLAUDE_CODE_MODELS, modelById } from '@/data/models';
import { claudeLocalStream } from '@/lib/claude-local';
import { claudeChatInput, claudeChatProblem, claudeChatScript, claudeFirstPrompt, claudeMissingSession, parseClaudeChatLine } from '@/lib/claude-local-chat';
import { terminalDir } from '@/lib/cuentas-dobles';
import { modelCatalog } from '@/lib/smo/catalog';
import { sessionOf } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

// === El modelo ===
check(CLAUDE_CODE_MODELS.length >= 4 && CLAUDE_CODE_MODELS.every((m) => m.localAgent?.runtime === 'claude' && m.id.startsWith('claude-code:')), 'Claude Code aparece como modelo del chat general (el de tu plan, Sonnet, Opus y Haiku)');
check(modelById('claude-code:opus').localAgent?.model === 'opus' && modelById('claude-code:plan').localAgent?.model === '', 'cada uno con su alias; «el de tu plan» no fija modelo');
check(!modelCatalog.all().some((m) => m.id.startsWith('claude-code:')), 'el SMO nunca lo usa de reserva automática: solo si lo eliges');

// === La orden ===
const app = claudeChatScript({ slot: 'app', model: 'sonnet', system: "Responde en español. Es 'importante'." });
check(app.includes('exec claude -p') && app.includes('--output-format stream-json') && app.includes('--include-partial-messages'), 'corre `claude -p` con salida stream-json y a pedazos');
check(app.includes("--tools ''") && app.includes('--strict-mcp-config') && !/--permission-mode|bypass|dangerously/.test(app), 'sin herramientas ni servidores MCP: solo responde');
check(!app.includes('CLAUDE_CONFIG_DIR') && app.includes('--model sonnet') && app.includes("Es '\\''importante'\\''"), 'Cuenta 1: las carpetas de siempre; el modelo y las instrucciones van bien citadas');
const second = claudeChatScript({ slot: 'terminal', model: '', sessionId: 'abc-123', deep: true });
check(second.includes(`export CLAUDE_CONFIG_DIR=${terminalDir('claude')}`) && !second.includes('--model') && second.includes('--resume abc-123') && second.includes('--effort high'), 'Cuenta 2: su carpeta; retoma la conversación y Profundo pide más esfuerzo');
check(!claudeChatScript({ slot: 'app', model: '', sessionId: 'x; rm -rf /' }).includes('rm -rf'), 'un id de sesión raro no entra en la orden');
check(app.includes('cd /root/.pyrohorns/chat-claude'), 'corre en una carpeta propia (sin el CLAUDE.md de ningún proyecto)');
const conWeb = claudeChatScript({ slot: 'app', model: 'sonnet', webSearch: true });
check(conWeb.includes('--tools WebSearch,WebFetch') && conWeb.includes('--allowedTools WebSearch,WebFetch') && conWeb.includes('--strict-mcp-config') && !conWeb.includes("--tools ''"), 'con el globo encendido: solo WebSearch y WebFetch, preaprobadas y sin MCP');
check(!/--permission-mode|bypass|dangerously|\bBash\b|\bRead\b|\bWrite\b|\bEdit\b/.test(conWeb), 'con el globo encendido sigue sin Bash/Read/Write/Edit ni permisos peligrosos');
check(claudeChatScript({ slot: 'app', model: 'sonnet', webSearch: false }).includes("--tools ''") && !claudeChatScript({ slot: 'app', model: 'sonnet', webSearch: false }).includes('WebSearch'), 'con el globo apagado (explícito): sigue con --tools vacío');
check(JSON.parse(claudeChatInput('hola')).message.content === 'hola', 'el mensaje va por la entrada, sin límite de largo en la orden');

// === Su salida ===
check(parseClaudeChatLine('{"type":"system","subtype":"init","session_id":"s1"}')?.kind === 'init', 'la sesión al empezar');
const d = parseClaudeChatLine('{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hol"}}}');
check(d?.kind === 'delta' && d.text === 'Hol', 'los pedazos de texto');
check(parseClaudeChatLine('{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"pienso"}}}')?.kind === 'thinking', 'y del razonamiento');
const r = parseClaudeChatLine('{"type":"result","subtype":"success","is_error":false,"result":"Hola.","session_id":"s1"}');
check(r?.kind === 'result' && r.ok && r.text === 'Hola.', 'el resultado');
const bad = parseClaudeChatLine('{"type":"result","subtype":"success","is_error":true,"result":"Not logged in · Please run /login"}');
check(bad?.kind === 'result' && !bad.ok, 'un resultado con error');
check(parseClaudeChatLine('no es json') === null && parseClaudeChatLine('{"type":"assistant","parent_tool_use_id":"t","message":{"content":[{"type":"text","text":"x"}]}}') === null, 'lo que no se entiende no cambia nada');

// === Los avisos ===
check(/Cuenta 2 de Claude Code no tiene sesión/.test(claudeChatProblem('Not logged in · Please run /login', 'terminal')) && /Perfil → Inicio de sesión/.test(claudeChatProblem('Invalid API key', 'app')), 'sin sesión: dice qué cuenta y manda a Perfil → Inicio de sesión');
check(/Cuenta 1 de Claude Code llegó a su límite/.test(claudeChatProblem("Claude AI usage limit reached|1767000000", 'app', Date.UTC(2026, 11, 30))) || /límite/.test(claudeChatProblem("You've hit your limit · resets 3pm", 'app')), 'sin cupo: lo dice y sugiere la otra cuenta');
check(claudeMissingSession('No conversation found with session ID: abc') && !claudeMissingSession('otra cosa'), 'reconoce una conversación que ya no existe');
const first = claudeFirstPrompt([{ role: 'system', content: 'sys' }, { role: 'user', content: 'Hola' }, { role: 'assistant', content: 'Buenas' }, { role: 'user', content: '¿Y ahora?' }]);
check(first.includes('Usuario: Hola') && first.includes('Asistente: Buenas') && first.endsWith('¿Y ahora?') && !first.includes('sys'), 'si el chat empezó con otro modelo, Claude Code recibe lo anterior');
check(claudeFirstPrompt([{ role: 'user', content: 'Solo esto' }]) === 'Solo esto', 'en un chat nuevo, solo la pregunta');

// === Un turno de verdad, con Debian simulado ===
type Listener = (e: { id: string; line?: string; exit?: number; error?: string }) => void;
const listeners = new Set<Listener>();
const started: string[] = [];
const sent: string[] = [];
let answer: (id: string) => void = () => {};
(globalThis as { __agentShim?: unknown }).__agentShim = {
  installed: (name?: string) => name === 'claude',
  listen: (l: Listener) => {
    listeners.add(l);
    return { remove: () => listeners.delete(l) };
  },
  start: (id?: string, script?: string) => {
    started.push(script ?? '');
    setTimeout(() => answer(id ?? ''), 5);
    return Promise.resolve();
  },
  send: (_id?: string, line?: string) => {
    sent.push(line ?? '');
    return true;
  },
  stop: () => null,
};
const emit = (id: string, line?: string, exit?: number, error?: string) => {
  for (const l of [...listeners]) l({ id, ...(line !== undefined ? { line } : {}), ...(exit !== undefined ? { exit } : {}), ...(error ? { error } : {}) });
};
const run = async (conversationId = 'chat-1', webSearch = false) => {
  const out: { type: string; text?: string; message?: string }[] = [];
  try {
    for await (const ev of claudeLocalStream({ runtime: 'claude', model: 'haiku' }, [{ role: 'user', content: 'Hola' }], { modelId: 'claude-code:haiku', mode: 'general' as never, deep: false, contextTokens: 1000, conversationId, webSearch })) out.push(ev as never);
  } catch (e) {
    out.push({ type: 'throw', message: e instanceof Error ? e.message : String(e) });
  }
  return out;
};

await (async () => {
  useSettings.getState().setCuentaAgente('claude', 'terminal');
  answer = (id) => {
    emit(id, '{"type":"system","subtype":"init","session_id":"sesion-ejemplo"}');
    emit(id, '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"Ho"}}}');
    emit(id, '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"la"}}}');
    emit(id, '{"type":"result","subtype":"success","is_error":false,"result":"Hola","session_id":"sesion-ejemplo"}');
  };
  let out = await run();
  check(out.filter((e) => e.type === 'token').map((e) => e.text).join('') === 'Hola' && out[out.length - 1]?.type === 'done', 'la respuesta llega a pedazos y termina');
  check(started[0]?.includes('CLAUDE_CONFIG_DIR=') && JSON.parse(sent[0] ?? '{}').message.content === 'Hola', 'con la Cuenta 2 elegida corre con su carpeta y recibe el mensaje');
  check(sessionOf('claude', 'chat:chat-1') === 'sesion-ejemplo', 'guarda la conversación de ese chat para retomarla');
  out = await run();
  check(started[1]?.includes('--resume sesion-ejemplo'), 'el siguiente mensaje retoma la misma conversación');

  useSettings.getState().setCuentaAgente('claude', 'app');
  answer = (id) => emit(id, '{"type":"result","subtype":"success","is_error":true,"result":"Not logged in · Please run /login"}');
  out = await run('chat-2');
  check(out.some((e) => e.type === 'throw' && /Cuenta 1 de Claude Code no tiene sesión/.test(e.message ?? '')), 'sin sesión en la cuenta elegida: lo avisa claro');
  check(!started[2]?.includes('CLAUDE_CONFIG_DIR='), 'y con la Cuenta 1 usa las carpetas de siempre');

  useSettings.getState().setCuentaAgente('claude', 'app');
  answer = (id) => emit(id, '{"type":"result","subtype":"success","is_error":false,"result":"Busqué.","session_id":"s-web"}');
  await run('chat-web-si', true);
  await run('chat-web-no', false);
  check(started[3]?.includes('--tools WebSearch,WebFetch') && started[3]?.includes('--allowedTools WebSearch,WebFetch'), 'turno real con webSearch=true: la orden lanza WebSearch y WebFetch');
  check(started[4]?.includes("--tools ''") && !started[4]?.includes('WebSearch'), 'turno real con webSearch=false: la orden sigue sin herramientas');

  // El motor general (engine.ts) pasa webSearch solo cuando la pregunta trae el globo (question.web) y no es lectura de una página concreta.
  const engineSrc = readFileSync(join(process.cwd(), 'src/lib/engine.ts'), 'utf8');
  check(engineSrc.includes('const webSearch = asking?.role === \'user\' && !!asking.web && !asking.web.page;') && engineSrc.includes('conversationId: convId_, webSearch }'), 'engine.ts calcula webSearch desde question.web de la pregunta y lo pasa al proveedor');
})();

// === Dónde se ve ===
{
  const picker = readFileSync(join(process.cwd(), 'src/components/agent-picker.tsx'), 'utf8');
  const prov = readFileSync(join(process.cwd(), 'src/providers/local-agents.ts'), 'utf8');
  check(picker.includes('title="Claude Code · Local"') && picker.includes('<CuentaSelector service="claude"') && picker.includes('CLAUDE_CODE_MODELS.map((m) => modelRow('), 'en el selector del chat general: Claude Code con su cuenta y sus modelos');
  check(prov.includes("ref.runtime === 'claude'") && prov.includes('claudeLocalStream(ref, messages, opts)'), 'el chat lo atiende como un agente local más');
}

done();
