// P104 ampliado, de punta a punta en el Taller con un Debian simulado: Antigravity agota su cupo a mitad de turno y se releva (o
// se avisa si nadie puede), el mismo turno no dispara dos relevos, el siguiente mensaje va directo al relevo sin gastar un turno,
// un relevo que también choca no vuelve al que ya falló, y Codex pasado del umbral cambia antes de agotarse.
import { check, done } from './helpers';
import { useAgent } from '@/store/agent';
import { useAgentCupo } from '@/store/agent-cupo';
import { useSettings, workshopOf } from '@/store/settings';
import { useSmoConfig } from '@/store/smo-config';
import { quotaManager } from '@/lib/smo/quota';
import { HANDOFF_PREFIX } from '@/lib/smo/agent-relief';

type Ev = { id: string; line?: string; exit?: number; error?: string };
const listeners = new Set<(e: Ev) => void>();
const started: string[] = [];
const installed = new Set<string>();
let codexLogged = false;
/** Lo que se le mandó a Codex por su protocolo (una línea JSON por llamada). */
const codexLines: { id: number; method: string; params: Record<string, unknown> }[] = [];
const emit = (e: Ev) => [...listeners].forEach((l) => l(e));
(globalThis as { __agentShim?: unknown }).__agentShim = {
  listen: (l: (e: Ev) => void) => {
    listeners.add(l);
    return { remove: () => listeners.delete(l) };
  },
  running: () => false,
  start: (id: string) => {
    started.push(id);
    return Promise.resolve();
  },
  stop: () => undefined,
  linux: () => ({ workspace: '/tmp/no-existe-relevo', installed: false }),
  installed: (name: string) => installed.has(name),
  run: (script: string) => Promise.resolve(/codex login status/.test(script) && codexLogged ? '0\nLogged in using ChatGPT' : '1\nno'),
  // Codex responde a cada llamada (el hilo «th1»); así se ve lo que recibió en `turn/start`.
  send: (id: string, line: string) => {
    if (id !== 'codex:taller') return false;
    const msg = JSON.parse(line) as { id: number; method: string; params: Record<string, unknown> };
    codexLines.push(msg);
    setTimeout(() => emit({ id, line: JSON.stringify({ id: msg.id, result: msg.method === 'thread/start' ? { thread: { id: 'th1' } } : {} }) }), 0);
    return true;
  },
};

const tick = async (n = 6) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 5));
};
const P = '/workspace/demo-relevo';
const chat = () => useAgent.getState().chats[P]!;
const notes = () => chat().items.filter((x) => x.kind === 'note').map((x) => (x.kind === 'note' ? x.text : ''));
const users = () => chat().items.filter((x) => x.kind === 'user').map((x) => (x.kind === 'user' ? x.text : ''));
const agyIds = () => started.filter((id) => id.startsWith('agy:taller:'));
const QUOTA = 'Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 166h56m21s.';
const agyLine = (o: unknown) => JSON.stringify(o);

async function main() {
  installed.add('agy');
  useSettings.getState().setWorkshop({ agent: 'agy', access: 'full' }, P);
  check(useSmoConfig.getState().agentRelief.enabled && useSmoConfig.getState().agentRelief.order.includes('agy'), 'relevo activado y Antigravity en la lista por defecto');

  // 1. Antigravity agota su cupo a mitad de turno y nadie más está listo: se avisa (no se queda parado en silencio).
  useAgent.getState().send(P, 'Revisa el módulo de pagos de prueba', false);
  await tick();
  const first = agyIds()[0]!;
  check(!!first && chat().busy, 'Antigravity trabajando');
  emit({ id: first, line: agyLine({ event: 'step_update', step_update: { step_type: 'tool', tool_info: { name: 'read_file' }, state: 'DONE', step_index: 1 } }) });
  emit({ id: first, line: agyLine({ event: 'result', result: { status: 'ERROR', error: QUOTA } }) });
  await tick();
  const until = quotaManager.exhaustedUntil('antigravity');
  const expected = Date.now() + (166 * 3600 + 56 * 60 + 21) * 1000;
  check(until !== null && Math.abs(until - expected) < 5000, 'Antigravity queda anotado sin cupo hasta la hora de su aviso');
  check(!!useAgentCupo.getState().until.antigravity, 'y se recuerda al cerrar la app');
  const nobody = notes().find((n) => n.startsWith('Antigravity llegó a su límite.'));
  check(!!nobody && nobody.includes('Se reinicia') && nobody.includes('Codex (no está instalado)'), `aviso de que nadie puede seguir, con la hora y por qué (${nobody})`);
  check(!chat().busy, 'la conversación queda libre');
  const before = notes().length;
  emit({ id: first, exit: 3, error: `error: ${QUOTA} AGY_ERROR:{"short_error":"RESOURCE_EXHAUSTED (code 429)"}` });
  await tick();
  check(notes().length === before && !chat().busy, 'el cierre del proceso no repite el aviso ni dispara otro relevo');

  // 2. Siguiente mensaje con Antigravity agotado y nadie más listo: se dice y va igual a Antigravity (quizá ya volvió).
  useAgent.getState().send(P, 'Sigue con eso', false);
  await tick();
  check(notes().some((n) => n.startsWith('Antigravity no tiene cupo.') && n.endsWith('lo intento igual con Antigravity.')), 'sin relevo posible, se intenta igual y se dice');
  check(users().at(-1) === 'Sigue con eso' && agyIds().length === 2, 'tu mensaje, tal cual, a Antigravity');
  emit({ id: agyIds()[1]!, line: agyLine({ event: 'result', result: { status: 'ERROR', error: QUOTA } }) });
  emit({ id: agyIds()[1]!, exit: 3, error: QUOTA });
  await tick();

  // 3. Ahora Codex está listo: el mensaje va directo a Codex, sin gastar un turno en Antigravity, completo y sin claves.
  installed.add('codex');
  codexLogged = true;
  useSettings.getState().setWorkshop({ agent: 'agy' }, P);
  const startsBefore = agyIds().length;
  const long = `Agrega la prueba del cobro: ${'paso '.repeat(150)}con token=abcd1234secreto`;
  useAgent.getState().send(P, long, false);
  await tick(12);
  check(agyIds().length === startsBefore, 'Antigravity no recibe nada (ya consta sin cupo)');
  check(workshopOf(useSettings.getState(), P).agent === 'codex', 'el selector pasa a Codex');
  check(notes().some((n) => n.startsWith('Antigravity no tiene cupo. Se reinicia') && n.includes('Tu mensaje va directo a Codex')), 'aviso del envío directo');
  check(users().at(-1) === long, 'en el chat queda tu mensaje tal cual');
  const turn = codexLines.find((l) => l.method === 'turn/start');
  const wire = String((turn?.params.input as { text?: string }[] | undefined)?.[0]?.text ?? '');
  check(wire.startsWith(`${HANDOFF_PREFIX} Antigravity no tiene cupo ahora`) && wire.includes('paso '.repeat(150).trim()) && wire.includes('token=[oculto]') && !wire.includes('abcd1234secreto'), 'Codex recibe el pedido completo, con el contexto y sin la clave');

  // 4. Codex también choca: no vuelve a Antigravity; como nadie más puede, se vuelve al agente de antes y se avisa.
  emit({ id: 'codex:taller', line: JSON.stringify({ method: 'error', params: { threadId: 'th1', willRetry: false, error: { message: "You've hit your usage limit. Upgrade to Pro or try again in 3 hours." } } }) });
  emit({ id: 'codex:taller', line: JSON.stringify({ method: 'turn/completed', params: { threadId: 'th1' } }) });
  await tick(12);
  check(agyIds().length === startsBefore, 'nunca de vuelta a Antigravity con este pedido');
  const back = notes().at(-1) ?? '';
  check(back.startsWith('Codex también llegó a su límite.') && back.endsWith('Vuelvo a Antigravity.'), `aviso del segundo choque (${back})`);
  check(Math.abs((quotaManager.exhaustedUntil('codex') ?? 0) - (Date.now() + 3 * 3_600_000)) < 5000, 'Codex también queda anotado hasta su hora');
  check(!chat().busy && notes().filter((n) => n.startsWith('Codex también')).length === 1, 'un solo aviso aunque Codex dijera dos veces que terminó');

  // 5. Codex al 97 % (lo publica él): con «cambiar antes de agotarse», el siguiente mensaje no le llega a él.
  useAgentCupo.getState().forget('codex');
  useAgentCupo.getState().setCodex({ primary: { percent: 97, resetsAt: Math.floor(Date.now() / 1000) + 3600, weekly: false }, secondary: null, at: Date.now() });
  useSettings.getState().setWorkshop({ agent: 'codex' }, P);
  installed.delete('agy');
  const turnsBefore = codexLines.filter((l) => l.method === 'turn/start').length;
  useAgent.getState().send(P, 'Otra tarea', false);
  await tick(12);
  check(notes().some((n) => n.startsWith('Codex va en el 97 % de su cupo.') && n.endsWith('lo intento igual con Codex.')), 'pasado del umbral y sin relevo: se dice y sigue con Codex');
  check(codexLines.filter((l) => l.method === 'turn/start').length === turnsBefore + 1, 'y Codex recibe el mensaje');
  emit({ id: 'codex:taller', line: JSON.stringify({ method: 'turn/completed', params: { threadId: 'th1' } }) });
  await tick();

  // 6. Con el cambio anticipado apagado, el 97 % no cambia nada.
  useSmoConfig.getState().updateAgentRelief({ early: false });
  const notesBefore = notes().length;
  useAgent.getState().send(P, 'Una más', false);
  await tick(12);
  check(notes().length === notesBefore && codexLines.filter((l) => l.method === 'turn/start').length === turnsBefore + 2, 'apagado: va directo a Codex sin avisos');
  emit({ id: 'codex:taller', line: JSON.stringify({ method: 'turn/completed', params: { threadId: 'th1' } }) });
  await tick();

  // 7. Codex publica su cupo en la cuenta: se guarda (sin hilo) y «alcanzado» lo anota sin cupo.
  emit({ id: 'codex:taller', line: JSON.stringify({ method: 'account/rateLimits/updated', params: { rateLimits: { limitId: 'codex', primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: Math.floor(Date.now() / 1000) + 7200 }, secondary: null, rateLimitReachedType: 'rate_limit_reached' } } }) });
  check(useAgentCupo.getState().codex?.primary?.percent === 100 && quotaManager.exhaustedUntil('codex') !== null, 'el aviso de cupo de Codex se guarda y lo anota agotado');

  done();
}

void main();
