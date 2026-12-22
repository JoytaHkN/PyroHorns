import { DSH, baseOf, dshInstallScript, dshPatch, dshPermission, dshTurnScript, dshWorkshopEvents, parseDshLine } from '@/lib/dsh';
import { check, done } from './helpers';

// Salida real de `dsh headless --json` 0.3.0-rc.4 (2026-12-22).
const lines = [
  '{"type":"session","sessionId":"session-c9cc28cf","cwd":"/w"}',
  '{"type":"status","phase":"turn_start","turn":1}',
  '{"type":"thinking","text":"Pienso un poco"}',
  '{"type":"text","text":"Voy a listar. "}',
  '{"type":"tool_call","callId":"call_1","tool":"bash","input":{"command":"ls"}}',
  '{"type":"tool_result","callId":"call_1","status":"error","result":"Error: sandbox","error":{"code":"SANDBOX_UNAVAILABLE"}}',
  '{"type":"final","sessionId":"session-c9cc28cf","reason":{"kind":"completed"},"text":"Listo"}',
  '{"type":"final","sessionId":"s","reason":{"kind":"error","error":{"message":"MISSING_CREDENTIAL x"}},"text":""}',
];
const p = lines.map((l) => parseDshLine(l));
check(p[0]?.kind === 'session' && (p[0] as { sessionId: string }).sessionId === 'session-c9cc28cf', 'sesión');
check(p[1]?.kind === 'other' && parseDshLine('dsh: aviso') === null && parseDshLine('{roto') === null, 'estado y basura se ignoran');
check(dshWorkshopEvents(p[2]!, 0)[0]?.kind === 'thinking' && dshWorkshopEvents(p[3]!, 1)[0]?.kind === 'text', 'razonamiento y texto');
const call = dshWorkshopEvents(p[4]!, 1)[0]!;
check(call.kind === 'tool' && call.name === 'bash' && call.detail === 'ls' && call.status === 'running', 'herramienta en curso');
const res = dshWorkshopEvents(p[5]!, 1)[0]!;
check(res.kind === 'tool' && res.id === (call as { id: string }).id && res.status === 'error' && res.output === 'Error: sandbox', 'resultado con el mismo id');
check(dshWorkshopEvents(p[6]!, 1).map((e) => e.kind).join() === 'idle', 'final correcto: solo cierra (el texto ya salió)');
const bad = dshWorkshopEvents(p[7]!, 1);
check(bad[0]?.kind === 'note' && (bad[0] as { text: string }).text.includes('MISSING_CREDENTIAL') && bad[1]?.kind === 'idle', 'final con error: aviso y cierre');

check(dshPermission('plan').mode === 'read-only' && dshPermission('full').mode === 'danger-full-access', 'permisos');
check(dshPermission('edits').mode === 'read-only' && !dshPermission('edits').exact && !dshPermission('ask').exact, 'sin aislamiento, ask/edits quedan en solo lectura');

const ds = JSON.parse(dshPatch({ kind: 'deepseek', key: 'k', model: 'deepseek-flash' }));
check(ds[0].config.provider === 'deepseek-official' && !JSON.stringify(ds).includes('"k"'), 'ruta DeepSeek oficial, sin la clave en el parche');
const oa = JSON.parse(dshPatch({ kind: 'openai', id: 'local-llama', baseURL: 'http://127.0.0.1:8080/v1', model: 'q', key: 'zzz' }));
check(oa[0].config.providers['local-llama'].api === 'openai-completions' && oa[0].config.providers['local-llama'].apiKeyEnv === 'DSH_ROUTE_KEY' && oa[1].config.provider === 'local-llama' && !JSON.stringify(oa).includes('zzz'), 'ruta compatible con OpenAI, clave solo por entorno');
let threw = false;
try {
  dshPatch({ kind: 'openai', id: 'X; rm', baseURL: 'u', model: 'm' });
} catch {
  threw = true;
}
check(threw, 'nombre de ruta no válido se rechaza');

const s = dshTurnScript({ prompt: "di 'hola'", route: { kind: 'openai', id: 'zen', baseURL: 'https://x/v1', model: 'm' }, access: 'plan', cwd: "/w/mi proyecto", sessionId: 'session-abc' });
check(s.includes("DSH_ROUTE_KEY='sin-clave'") && s.includes('--permission-mode read-only') && s.includes('--approval-policy never') && s.includes('--session-id session-abc'), 'turno: ruta sin clave, solo lectura, retoma la sesión');
check(s.includes(`'di '\\''hola'\\'''`) && s.includes("cd '/w/mi proyecto'"), 'turno: comillas del mensaje y de la carpeta');
check(!dshTurnScript({ prompt: 'a', route: { kind: 'deepseek', key: 'k1' }, access: 'full', sessionId: 'x;y' }).includes('--session-id'), 'sesión con caracteres raros no se pasa');
check(dshTurnScript({ prompt: 'a', route: { kind: 'deepseek', key: 'k1' }, access: 'full' }).includes("DEEPSEEK_API_KEY='k1'"), 'clave de DeepSeek por entorno');
const inst = dshInstallScript();
check(inst.includes(DSH.integrity) && inst.includes(`@deepseek-ai/dsh@${DSH.version}`) && inst.includes('--ignore-scripts'), 'instalación con versión y huella fijadas');
check(inst.includes('dsh --version') && inst.indexOf('dsh --version') < inst.lastIndexOf('.dsh-version'), 'prueba de humo antes de marcar la versión');
check(baseOf('https://opencode.ai/zen/v1/chat/completions') === 'https://opencode.ai/zen/v1' && baseOf('https://x/y') === null, 'base de la API');
done();
