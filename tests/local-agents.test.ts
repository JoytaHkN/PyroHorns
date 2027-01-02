import {
  agyAwaitingCode,
  agyLoginFailure,
  agyLoginMenuVisible,
  agyLoginScript,
  agyModelArgs,
  agyModelsScript,
  agyOAuthUrl,
  agySignedIn,
  agyTurnScript,
  base64,
  openCodeCatalog,
  parseAgyLine,
  parseAgyModels,
  promptFrom,
  stripAnsi,
  translateOpenCodeEvent,
} from '@/lib/local-agents';
import { check, done } from './helpers';

/* Antigravity: la lista de modelos, en sus tres formatos. */
const models = parseAgyModels('gemini-3.7-flash-low Gemini 3.7 Flash (Low)\ngemini-3.1-pro-high\ngemini-3.6-flash\nclaude-opus-4-6-thinking\n');
check(models.length === 4 && models[0]!.slug === 'gemini-3.7-flash-low' && models[0]!.label === 'Gemini 3.7 Flash (Low)', 'models: id y nombre');
check(models[0]!.base === 'gemini-3.7-flash' && models[0]!.effort === 'low' && models[1]!.effort === 'high', 'models: el esfuerzo se separa');
check(models[2]!.effort === undefined && models[3]!.base === 'claude-opus-4-6-thinking', 'models: solo low/medium/high; -thinking es parte del nombre');
check(agyModelArgs('gemini-3.7-flash-low').join(' ') === '--model gemini-3.7-flash --effort low' && agyModelArgs('claude-opus-4-6-thinking').join(' ') === '--model claude-opus-4-6-thinking', 'la CLI recibe modelo y esfuerzo');
check(agyModelArgs(undefined).length === 0 && agyModelArgs('default').length === 0, 'sin modelo no se manda nada');

const turn = agyTurnScript({ prompt: "mira esto: it's 'raro'", model: 'gemini-3.7-flash-low', conversationId: 'abc-123', access: 'plan' });
check(turn.includes(`--print 'mira esto: it'\\''s '\\''raro'\\'''`), 'el texto va citado y al final, tras --print');
check(turn.indexOf('--conversation') < turn.indexOf('--model') && turn.indexOf('--model') < turn.indexOf('--mode plan') && turn.indexOf('--mode plan') < turn.indexOf('--print'), 'orden: conversación, modelo, modo y print');
check(turn.includes('SSH_CONNECTION=') && turn.includes('CI=1'), 'sesión remota (token en archivo) y modo sin interfaz');
check(agyTurnScript({ prompt: 'x', access: 'edits' }).includes('--mode accept-edits') && agyTurnScript({ prompt: 'x', access: 'full' }).includes('--dangerously-skip-permissions'), 'acceso en el Taller');
check(agyLoginScript().includes(`script -qefc`) && agyLoginScript().includes('stty rows 24 cols 1000') && !agyLoginScript().includes('CI=1'), 'entrar: PTY con tamaño y sin modo CI');
check(agyModelsScript().includes('agy models') && agyModelsScript().includes('SSH_CONNECTION='), 'modelos con la misma sesión remota');

/* Antigravity: las líneas del flujo. */
const init = parseAgyLine(JSON.stringify({ event: 'init', conversation_id: 'c-1', init: { model: 'gemini-3.7-flash' } }));
check(init?.kind === 'init' && init.model === 'gemini-3.7-flash' && init.conversationId === 'c-1', 'init: conversación y modelo');
const text = parseAgyLine(JSON.stringify({ event: 'step_update', step_update: { step_type: 'agent_response', text_delta: 'Hola' } }));
check(text?.kind === 'text' && text.text === 'Hola', 'texto que llega a pedazos');
const tool = parseAgyLine(JSON.stringify({ event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_info: { name: 'run_command', error: { message: 'falló' } } } }));
check(tool?.kind === 'tool' && tool.tool?.name === 'run_command' && tool.tool.error === 'falló', 'herramienta y su error');
const result = parseAgyLine(JSON.stringify({ event: 'result', conversation_id: 'c-1', result: { status: 'SUCCESS', response: 'Hola mundo' } }));
check(result?.kind === 'result' && result.result?.text === 'Hola mundo' && result.conversationId === 'c-1', 'resultado: el texto limpio de verdad');
check(parseAgyLine('no es json') === null && parseAgyLine('{}')?.kind === 'other', 'lo que no se entiende no cambia nada');

/* OpenCode: el catálogo del servidor. */
const catalog = openCodeCatalog(
  { data: [{ id: 'opencode', name: 'OpenCode' }, { id: 'other', name: 'Otra' }] },
  { data: [{ id: 'big-pickle', name: 'Big Pickle', description: 'Perfil del proveedor', providerID: 'opencode', capabilities: { tools: true, input: ['image'] } }, { id: 'raro', providerID: 'other', enabled: false }, { id: 'x', providerID: 'otro' }] },
);
check(catalog.length === 2 && catalog[0]!.id === 'opencode-local:opencode/big-pickle' && catalog[0]!.providerName === 'OpenCode', 'catálogo: modelos habilitados, con su empresa');
check(catalog[0]!.description === 'Perfil del proveedor' && catalog[0]!.tools === true && catalog[0]!.vision === true, 'catálogo: conserva descripción y capacidades declaradas');
check(catalog[1]!.providerName === 'otro' && catalog[1]!.technical === 'otro/x', 'catálogo: empresa desconocida y el id técnico');
check(openCodeCatalog(null, null).length === 0, 'catálogo: sin servidor, vacío');

/* OpenCode: los eventos del flujo. */
const sid = 'ses_1';
const ev = (o: unknown) => translateOpenCodeEvent(JSON.stringify(o), sid);
const delta = ev({ type: 'session.text.delta', data: { sessionID: sid, assistantMessageID: 'm', delta: 'hola' } });
check(delta?.type === 'text' && delta.text === 'hola', 'evento: texto');
check(ev({ type: 'session.text.delta', data: { sessionID: 'otra', delta: 'x' } }) === null, 'evento: otra sesión se ignora');
const reasoning = ev({ type: 'session.reasoning.delta', data: { sessionID: sid, delta: 'pienso' } });
check(reasoning?.type === 'reasoning' && reasoning.text === 'pienso', 'evento: razonamiento');
/* El delta y el final de una misma parte comparten clave: si no, el final se pintaba como una respuesta nueva (salía dos veces). */
const part = { sessionID: sid, assistantMessageID: 'm1', ordinal: 2 };
const d1 = ev({ type: 'session.text.delta', data: { ...part, delta: 'Hola ' } });
const d2 = ev({ type: 'session.text.delta', data: { ...part, delta: 'mundo' } });
const ended = ev({ type: 'session.text.ended', data: { ...part, text: 'Hola mundo' } });
check(d1?.type === 'text' && d2?.type === 'text' && ended?.type === 'text-done' && ended.text === 'Hola mundo', 'parte: los deltas y el final se reconocen, y el final trae el texto completo');
check(d1?.type === 'text' && d2?.type === 'text' && ended?.type === 'text-done' && d1.partKey === d2.partKey && d1.partKey === ended.partKey, 'parte: delta y final llevan la misma clave (una sola respuesta)');
const next = ev({ type: 'session.text.delta', data: { ...part, ordinal: 3, delta: 'otra' } });
const otherMessage = ev({ type: 'session.text.delta', data: { ...part, assistantMessageID: 'm2', delta: 'otra' } });
check(d1?.type === 'text' && next?.type === 'text' && otherMessage?.type === 'text' && next.partKey !== d1.partKey && otherMessage.partKey !== d1.partKey, 'parte: otro bloque u otro mensaje, otra clave');
const thought = ev({ type: 'session.reasoning.delta', data: { ...part, delta: 'pienso' } });
check(d1?.type === 'text' && thought?.type === 'reasoning' && thought.partKey !== d1.partKey, 'parte: el razonamiento no comparte clave con el texto');
check(ev({ type: 'session.execution.succeeded', data: { sessionID: sid } })?.type === 'idle', 'evento: terminó');
check(ev({ type: 'session.execution.interrupted', data: { sessionID: sid } })?.type === 'idle', 'evento: interrumpido');
check(ev({ type: 'session.execution.failed', data: { sessionID: sid, error: { message: 'sin saldo' } } })?.type === 'failed', 'evento: falló');
check(ev({ type: 'permission.asked', data: { sessionID: sid, id: 'p1' } })?.type === 'permission', 'evento: permiso');
check(ev({ type: 'form.created', data: { form: { id: 'f1', sessionID: sid } } })?.type === 'form', 'evento: pregunta');
check(ev({ type: 'session.step.ended', data: { sessionID: sid, tokens: { input: 10, output: 4 } } })?.type === 'tokens', 'evento: uso');
check(ev({ type: 'session.unknown', data: {} }) === null && translateOpenCodeEvent('roto', sid) === null, 'evento: lo demás se ignora');

/* Comunes. */
check(promptFrom([{ role: 'system', content: 's' }, { role: 'user', content: 'uno' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'dos' }]) === 'dos', 'la pregunta es la última del usuario');
check(promptFrom([{ role: 'system', content: 's' }]) === 's', 'sin pregunta, todo el texto');
check(base64('opencode:secreto') === 'b3BlbmNvZGU6c2VjcmV0bw==' && base64('ñ') === 'w7E=', 'base64 de UTF-8');

/* Entrar en Antigravity: la pantalla. */
const raw = '\u001b[2J\u001b[1;1HSelect login method\r\n  1. Google OAuth\r\n  2. Use a Google Cloud project\r\n';
const clean = stripAnsi(raw);
check(agyLoginMenuVisible(clean) && !agyAwaitingCode(clean), 'se reconoce el menú para aceptarlo');
const withUrl = `${clean}Open: https://accounts.google.com/o/oauth2/auth?client_id=abc&state=xyz\nPaste the authorization code below\n`;
check(agyOAuthUrl(withUrl) === 'https://accounts.google.com/o/oauth2/auth?client_id=abc&state=xyz', 'se saca la dirección de Google');
check(agyAwaitingCode(withUrl) && !agySignedIn(withUrl), 'se reconoce que pide el código');
check(agyOAuthUrl('https://accounts.google.com/o/oauth2/auth?client_id=abc&st\nate=xyz\n\nmás texto') === 'https://accounts.google.com/o/oauth2/auth?client_id=abc&state=xyz', 'la dirección partida se vuelve a juntar');
check(agyOAuthUrl('mira https://otro.cl') === null, 'solo se abre la de Google');
check(agySignedIn('Successfully signed in as a@b.cl') && agyLoginFailure('token exchange failed') !== null && agyLoginFailure('todo bien') === null, 'entró o falló');

// P117: el inicio usa `agy login --no-browser` (texto plano), no la pantalla interactiva.
{
  const sc = agyLoginScript();
  check(sc.includes('agy login --no-browser') && !/exec agy'/.test(sc), 'entrar: usa «agy login --no-browser», no la TUI');
  const plano = 'Browser sign-in isn\'t available here\nOpen this URL in a browser to sign in with Google:\n  https://accounts.google.com/o/oauth2/auth?access_type=offline&state=abc\nPaste the authorization code (or full callback URL) and press Enter:\n';
  check(agyAwaitingCode(plano), 'login plano: se reconoce que pide el código');
  check(agyOAuthUrl(plano) === 'https://accounts.google.com/o/oauth2/auth?access_type=offline&state=abc', 'login plano: se toma la URL');
  check(!!agyLoginFailure('Error: login cancelled: no authorization code was entered'), 'login plano: se reconoce el login cancelado');
}

done();
