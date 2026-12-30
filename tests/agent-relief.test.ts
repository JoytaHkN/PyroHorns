// P104: relevo de Claude Code cuando agota su cupo — detección, hora de reinicio, elección, configuración y traspaso.
import { check, done } from './helpers';
import { quotaStop, resetFromText, RESUME_MESSAGE, zoneOffset } from '@/lib/claude-usage';
import {
  AGENT_RELIEF_DEFAULTS,
  chooseRelief,
  claudeLimit,
  handoffMessage,
  HANDOFF_MAX,
  HANDOFF_PREFIX,
  LEGACY_RELIEF_ORDER,
  limitFromText,
  MAX_RELIEF_HOPS,
  migrateAgentRelief,
  noReliefAlert,
  noReliefNote,
  pendingRequest,
  redactSecrets,
  reliefNote,
  reliefOrder,
  turnWork,
  upgradeReliefOrder,
  type ReliefProbe,
} from '@/lib/smo/agent-relief';
import { migrateSmoConfig } from '@/store/smo-config';
import { quotaManager } from '@/lib/smo/quota';
import type { AgentItem } from '@/lib/agent-chat';
import type { WorkshopAgent } from '@/store/agent';

const now = Date.UTC(2026, 11, 27, 12, 0); // 27-12-2026, 12:00 UTC
const sec = (ms: number) => Math.floor(ms / 1000);

// === Detección del límite ===
const real = "You've hit your 5-hour limit · resets 8:20pm (UTC)";
const hit = claudeLimit({ is_error: true, result: real }, null, now);
check(hit?.kind === 'plan' && hit.category === 'quota_exhausted' && hit.resetsAt === sec(Date.UTC(2026, 11, 27, 20, 20)), 'el aviso real (solo texto) dispara el relevo con su hora');
check(claudeLimit({ is_error: true, api_error_status: 429, result: "API Error: 429 You've hit your weekly limit · resets Dec 29, 5pm (UTC)" }, null, now)?.weekly === true, '429 con el texto: límite semanal');
const rejected = { resetsAt: sec(now) + 3600, weekly: false };
check(claudeLimit({ is_error: true, result: 'Error' }, rejected, now)?.resetsAt === rejected.resetsAt, 'un rate_limit_event rechazado basta');
check(claudeLimit({ is_error: true, result: 'Claude AI usage limit reached|1767000000' }, null, now)?.kind === 'plan', 'formato antiguo «usage limit reached»');
check(claudeLimit({ is_error: true, result: 'Your credit balance is too low to access the Anthropic API.' }, null, now)?.kind === 'funds', 'sin crédito también releva');
check(claudeLimit({ is_error: true, result: "You've hit your monthly spend limit." }, null, now)?.category === 'insufficient_funds', 'el tope de gasto releva (esperar no sirve)');
check(claudeLimit({ is_error: true, result: 'You are out of usage credits.' }, null, now)?.kind === 'funds', 'sin créditos de uso');
check(claudeLimit({ is_error: false, result: real }, null, now) === null, 'si el turno terminó bien no hay relevo');
check(claudeLimit({ is_error: true, result: 'fetch failed: network error' }, null, now) === null, 'un error de red no releva');
check(claudeLimit({ is_error: true, result: 'Permission denied' }, null, now) === null, 'un permiso negado no releva');
check(claudeLimit({ is_error: true, result: 'Detenido. El siguiente mensaje retoma la conversación.' }, null, now) === null, 'detenido por el usuario no releva');
check(claudeLimit({ is_error: true, api_error_status: 429, result: 'x' }, null, now) === null, 'un 429 pasajero sin el texto no releva');
check(claudeLimit({ is_error: true, result: 'API Error: 429 Too Many Requests' }, null, now) === null, 'un límite de peticiones de Claude no releva');
check(limitFromText('Rate limit exceeded for free models', now)?.kind === 'rate', 'en el relevo, un límite de peticiones sí cuenta');
const codexHit = limitFromText("You've hit your usage limit. Upgrade to Pro or try again in 2 days 3 hours.", now);
check(codexHit?.kind === 'plan' && codexHit.resetsAt === sec(now + (2 * 24 + 3) * 3_600_000), 'Codex: «try again in 2 days 3 hours»');
check(limitFromText('Falló la compilación', now) === null && limitFromText('', now) === null, 'otros textos no son límite');

// === Hora de reinicio ===
check(resetFromText('resets 8pm (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 20, 0)), 'sin minutos, con zona');
check(resetFromText('resets 9am (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 28, 9, 0)), 'si ya pasó hoy, es mañana');
check(resetFromText('resets 20:20 (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 20, 20)), 'formato de 24 h');
check(resetFromText('resets 8:20 p.m. (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 20, 20)), '«p.m.» con puntos');
check(resetFromText('resets 8:20pm (UTC+2)', now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 18, 20)), 'zona con desfase fijo');
check(resetFromText('resets 12am (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 28, 0, 0)), 'medianoche');
check(resetFromText('resets Dec 29, 5pm (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 29, 17, 0)), 'con fecha');
check(resetFromText('resets Jan 2 at 5pm (UTC)', now)?.resetsAt === sec(Date.UTC(2027, 0, 2, 17, 0)), 'con fecha del año siguiente');
check(zoneOffset('America/Santiago', now) === -180 && resetFromText('resets 8pm (America/Santiago)', now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 23, 0)), 'zona con nombre (IANA)');
const local = new Date(now);
local.setHours(18, 0, 0, 0);
if (local.getTime() <= now) local.setDate(local.getDate() + 1);
check(resetFromText("You've hit your limit · resets 6pm", now)?.resetsAt === sec(local.getTime()), 'sin zona: hora local');
check(resetFromText('resets 25:00', now) === null && resetFromText('resets soon', now) === null && resetFromText('resets 6 months', now) === null, 'horas imposibles o sin hora: nada');
check(resetFromText("You've hit your weekly limit · resets 8pm (UTC)", now)?.weekly === true, 'semanal por el texto');
// La tarjeta de espera ya sale con solo el texto (antes hacía falta la ventana anotada ≥ 95 %).
check(quotaStop({ is_error: true, result: real }, null, null, now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 20, 20)), 'tarjeta de espera con solo el texto');
check(quotaStop({ is_error: true, api_error_status: 429 }, null, { fiveHour: { percent: 20, resetsAt: sec(now) + 60 }, at: now }, now) === null, 'un 429 pasajero sigue sin pausar');

// === Elección del relevo ===
const ready = (agent: WorkshopAgent, extra: Partial<ReliefProbe> = {}): ReliefProbe => ({ agent, ready: true, cost: 'free', quotaOk: true, modelLabel: agent, ...extra });
const probes = (table: Partial<Record<WorkshopAgent, ReliefProbe | Error>>) => {
  const asked: WorkshopAgent[] = [];
  const probe = async (a: WorkshopAgent) => {
    asked.push(a);
    const r = table[a];
    if (r instanceof Error) throw r;
    return r ?? { agent: a, ready: false, why: 'no está', cost: 'unknown' as const, quotaOk: true, modelLabel: '' };
  };
  return { probe, asked };
};
const order = AGENT_RELIEF_DEFAULTS.order;
check(order.join() === 'codex,agy,opencode,cloud' && AGENT_RELIEF_DEFAULTS.enabled, 'por defecto: activado, Codex → Antigravity → OpenCode → Nube');
check(AGENT_RELIEF_DEFAULTS.early && AGENT_RELIEF_DEFAULTS.earlyAt === 95, 'por defecto: cambia antes de agotarse, al 95 %');
await (async () => {
  let p = probes({ codex: ready('codex', { cost: 'subscription' }), opencode: ready('opencode') });
  let r = await chooseRelief(order, ['claude'], p.probe);
  check(r.choice?.agent === 'codex' && p.asked.join() === 'codex', 'el primero listo, sin preguntar a los demás');
  p = probes({ opencode: ready('opencode'), cloud: ready('cloud') });
  r = await chooseRelief(order, ['claude'], p.probe);
  check(r.choice?.agent === 'opencode' && r.skipped[0]?.agent === 'codex', 'Codex sin sesión → OpenCode');
  p = probes({ codex: ready('codex'), opencode: ready('opencode') });
  r = await chooseRelief(order, ['claude', 'codex'], p.probe);
  check(r.choice?.agent === 'opencode' && !p.asked.includes('codex'), 'no repite uno ya probado');
  p = probes({ codex: ready('codex', { cost: 'paid' }), opencode: ready('opencode', { cost: 'paid' }), cloud: ready('cloud', { cost: 'unknown', guarded: true }) });
  r = await chooseRelief(LEGACY_RELIEF_ORDER, ['claude'], p.probe);
  check(r.choice?.agent === 'cloud' && r.skipped.length === 2 && r.skipped.every((s) => s.needsAuth), 'de pago sin CostGuard: se salta y pide autorización; la Nube la decide CostGuard');
  p = probes({ codex: ready('codex', { quotaOk: false }), opencode: ready('opencode') });
  r = await chooseRelief(order, ['claude'], p.probe);
  check(r.choice?.agent === 'opencode' && /cupo/.test(r.skipped[0]!.why), 'con su cupo agotado no releva');
  p = probes({ codex: new Error('sin Debian'), opencode: ready('opencode') });
  r = await chooseRelief(order, ['claude'], p.probe);
  check(r.choice?.agent === 'opencode' && r.skipped[0]?.why === 'sin Debian', 'si la comprobación falla, sigue con el siguiente');
  p = probes({});
  r = await chooseRelief(order, ['claude'], p.probe);
  check(r.choice === null && r.skipped.length === 4, 'nadie listo → nada (queda la espera de siempre)');
  r = await chooseRelief([], ['claude'], probes({ codex: ready('codex') }).probe);
  check(r.choice === null, 'lista vacía → nada');
  p = probes({ agy: ready('agy', { cost: 'subscription' }) });
  r = await chooseRelief(LEGACY_RELIEF_ORDER, ['claude'], p.probe);
  check(r.choice === null && !p.asked.includes('agy'), 'Antigravity no entra si no está en la lista');
  p = probes({ codex: ready('codex', { quotaOk: false }), agy: ready('agy', { cost: 'subscription' }) });
  r = await chooseRelief(order, ['claude'], p.probe);
  check(r.choice?.agent === 'agy', 'por defecto, Antigravity releva si Codex no puede');
  // Antigravity como origen: el que falló nunca se vuelve a elegir con ese pedido, aunque parezca listo.
  p = probes({ codex: ready('codex', { cost: 'subscription' }), agy: ready('agy', { cost: 'subscription' }), opencode: ready('opencode') });
  r = await chooseRelief(order, ['agy'], p.probe);
  check(r.choice?.agent === 'codex' && !p.asked.includes('agy'), 'Antigravity agotado → Codex, sin preguntarle a Antigravity');
  r = await chooseRelief(order, ['agy', 'codex'], p.probe);
  check(r.choice?.agent === 'opencode' && !p.asked.includes('agy'), 'si Codex también choca, sigue OpenCode; nunca de vuelta a Antigravity');
  r = await chooseRelief(order, ['agy', 'codex', 'opencode', 'cloud'], p.probe);
  check(r.choice === null, 'si ya chocaron todos, nadie');
})();
check(reliefOrder(['dsh', 'claude', 'codex', 'local', 'x', 'dsh', 'agy']).join() === 'dsh,codex,agy', 'la lista solo admite relevos, sin repetir');
check(MAX_RELIEF_HOPS === 3, 'como mucho 3 saltos por pedido');

// === Configuración ===
const v2 = migrateSmoConfig({ strategy: 'manual', preferredProvider: 'gemini', disabledProviders: ['nvidia'], economic: { defaultAuthMode: 'global', globalAuthEnabled: true, globalDailyBudgetUsd: 2, projectBudgets: {} } }, 2);
check(v2.agentRelief.enabled && v2.agentRelief.order.join() === 'codex,agy,opencode,cloud' && v2.agentRelief.early && v2.economic.defaultAuthMode === 'global' && v2.strategy === 'manual', 'de la versión 2: relevo activado por defecto y lo demás intacto');
const v3 = migrateSmoConfig({ agentRelief: { enabled: false, order: ['dsh', 'codex', 'claude', 'dsh'] } }, 3);
check(!v3.agentRelief.enabled && v3.agentRelief.order.join() === 'dsh,codex', 'versión 3: se respeta lo elegido, limpio');
check(migrateSmoConfig(null, 3).agentRelief.enabled && migrateSmoConfig({}, 1).economic.defaultAuthMode === 'per_operation', 'datos vacíos o viejos: valores por defecto');
check(migrateAgentRelief({ enabled: 'si', order: 'codex' }).enabled === true && migrateAgentRelief({ enabled: 'si', order: 'codex' }).order.join() === 'codex,agy,opencode,cloud', 'valores con otro tipo: por defecto');
// Versión 3 → 4: a quien no tocó el orden se le suma Antigravity; a quien lo cambió, se le respeta.
const v3default = migrateSmoConfig({ agentRelief: { enabled: true, order: ['codex', 'opencode', 'cloud'] } }, 3);
check(v3default.agentRelief.order.join() === 'codex,agy,opencode,cloud' && v3default.agentRelief.early && v3default.agentRelief.earlyAt === 95, 'versión 3 con el orden de antes: pasa al nuevo, con Antigravity y el cambio anticipado');
const v3custom = migrateSmoConfig({ agentRelief: { enabled: true, order: ['opencode', 'codex'] } }, 3);
check(v3custom.agentRelief.order.join() === 'opencode,codex', 'versión 3 con un orden propio: intacto');
const v4removed = migrateSmoConfig({ agentRelief: { enabled: true, order: ['codex', 'opencode', 'cloud'], early: false, earlyAt: 90 } }, 4);
check(v4removed.agentRelief.order.join() === 'codex,opencode,cloud' && !v4removed.agentRelief.early && v4removed.agentRelief.earlyAt === 90, 'versión 4: quitar Antigravity queda quitado y el umbral se conserva');
check(migrateAgentRelief({ order: ['codex', 'opencode', 'cloud'] }).order.join() === 'codex,opencode,cloud', 'al editar no se vuelve a sumar Antigravity');
check(migrateAgentRelief({ earlyAt: 5 }).earlyAt === 50 && migrateAgentRelief({ earlyAt: 120 }).earlyAt === 99 && migrateAgentRelief({ earlyAt: 'x' }).earlyAt === 95, 'umbral acotado entre 50 y 99');
check(upgradeReliefOrder({ enabled: true, order: ['codex'], early: true, earlyAt: 95, cuentas: true }).order.join() === 'codex', 'la mejora solo toca el orden de antes');

// === Traspaso ===
const items: AgentItem[] = [
  { kind: 'user', id: 'u1', text: 'Arregla el login y agrega una prueba. Mi clave es sk-abcdefghijklmnopqrstuvwxyz123456 y password=hunter22' },
  { kind: 'text', id: 't1', text: 'Voy a revisar el login.' },
  { kind: 'tool', id: 'a', name: 'Read', detail: 'src/login.ts', status: 'done' },
  { kind: 'tool', id: 'b', name: 'Edit', detail: 'src/login.ts', status: 'done' },
  { kind: 'tool', id: 'c', name: 'Bash', detail: 'npm test\nmás', status: 'error' },
  { kind: 'tool', id: 'd', name: 'permiso', detail: 'x', status: 'ask' },
  { kind: 'text', id: 't2', text: 'Cambié la validación; falta la prueba. Token: Bearer abcdefghijklmnopqrstuvwxyz0123' },
  { kind: 'note', id: 'n1', text: real },
];
const work = turnWork(items);
check(work.steps.length === 3 && work.files.join() === 'src/login.ts' && work.steps[2] === 'Bash: npm test (error)', 'lo que alcanzó a hacer: pasos y archivos tocados');
const msg = handoffMessage({ request: pendingRequest(items), limited: ['Claude Code'], work });
check(msg.startsWith(HANDOFF_PREFIX) && msg.includes('Claude Code llegó') && msg.includes('git status') && msg.includes('Edit: src/login.ts'), 'el traspaso lleva el pedido, lo hecho y que revise el estado');
check(!/sk-abcdef|hunter22|abcdefghijklmnopqrstuvwxyz0123/.test(msg) && msg.includes('[oculto]'), 'sin claves ni contraseñas');
const many: AgentItem[] = [{ kind: 'user', id: 'u', text: 'x'.repeat(5000) }, ...Array.from({ length: 60 }, (_, i): AgentItem => ({ kind: 'tool', id: `t${i}`, name: 'Bash', detail: `comando largo ${'y'.repeat(200)} ${i}`, status: 'done' })), { kind: 'text', id: 'z', text: 'z'.repeat(5000) }];
const long = handoffMessage({ request: pendingRequest(many), limited: ['Claude Code', 'Codex'], work: turnWork(many) });
check(long.length <= HANDOFF_MAX && long.includes('Claude Code y Codex llegaron') && long.includes('paso(s) más'), `traspaso acotado (${long.length} ≤ ${HANDOFF_MAX})`);
check(handoffMessage({ request: 'hola', limited: ['Claude Code'], work: { steps: [], files: [], lastText: null } }).includes('no alcanzó a usar herramientas'), 'sin herramientas, se dice');
const resumed: AgentItem[] = [{ kind: 'user', id: '1', text: 'Haz el informe' }, { kind: 'user', id: '2', text: RESUME_MESSAGE }, { kind: 'user', id: '3', text: `${HANDOFF_PREFIX} otro` }];
check(pendingRequest(resumed) === 'Haz el informe', 'el pedido pendiente salta «continúa» y traspasos anteriores');
check(redactSecrets('ghp_abcdefghijklmnopqrstuvwxyz0123 AIzaSyA1234567890abcdefghijklmnopqrstu') === '[oculto] [oculto]' && redactSecrets('cuenta los tokens: 12') === 'cuenta los tokens: 12', 'oculta tokens conocidos sin tocar texto normal');
const noteText = reliefNote({ from: 'Claude Code', hit: { kind: 'plan', weekly: false }, when: 'Se reinicia hoy a las 20:20 (en 8 h 20 min)', to: 'Codex', model: 'su modelo por defecto', again: false });
check(noteText.startsWith('Claude Code llegó a su límite. Se reinicia hoy a las 20:20') && noteText.includes('Sigo con Codex · su modelo por defecto') && noteText.includes('selector'), 'aviso en el chat: límite, hora y relevo');
check(reliefNote({ from: 'Codex', hit: { kind: 'rate', weekly: false }, when: '', to: 'OpenCode', model: 'Big Pickle', again: true }) === 'Codex también llegó a su límite de peticiones. Sigo con OpenCode · Big Pickle.', 'aviso del segundo salto');

// === Aviso cuando nadie puede seguir (chat y celular) ===
const skipped = [
  { name: 'Codex', why: 'sin sesión iniciada' },
  { name: 'OpenCode', why: 'no está instalado' },
];
const nobody = noReliefNote({ from: 'Claude Code', hit: { kind: 'plan', weekly: true }, when: 'Se reinicia hoy a las 20:20 (en 2 h 14 min)', skipped, again: false });
check(nobody === 'Claude Code llegó a su límite semanal. Se reinicia hoy a las 20:20 (en 2 h 14 min). Ningún otro agente puede seguir ahora: Codex (sin sesión iniciada), OpenCode (no está instalado).', 'aviso del chat: límite, hora y por qué no sigue cada agente');
check(noReliefNote({ from: 'Claude Code', hit: { kind: 'funds', weekly: false }, when: '', skipped: [], again: false }) === 'Claude Code se quedó sin crédito. No hay otro agente disponible para seguir con el pedido.', 'sin crédito, sin hora y sin agentes en la lista');
const back = noReliefNote({ from: 'Codex', hit: { kind: 'rate', weekly: false }, when: '', skipped: [{ name: 'OpenCode', why: 'su cupo está agotado' }], again: true, back: 'Claude Code' });
check(back === 'Codex también llegó a su límite de peticiones. Ningún otro agente puede seguir ahora: OpenCode (su cupo está agotado). Vuelvo a Claude Code.', 'tras un relevo que también se agotó, dice a quién se vuelve');
check(!nobody.includes('Vuelvo a') && !nobody.includes('también'), 'sin relevo previo, ni «también» ni «Vuelvo a»');
const alert = noReliefAlert({ from: 'Claude Code', hit: { kind: 'plan', weekly: false }, when: 'Se reinicia hoy a las 20:20 (en 2 h 14 min)', skipped });
check(alert.title === 'Claude Code llegó a su límite' && alert.text === 'Ningún otro agente pudo seguir con el pedido. Codex (sin sesión iniciada), OpenCode (no está instalado). Se reinicia hoy a las 20:20 (en 2 h 14 min).', 'aviso del celular: título corto y detalle en el cuerpo');
check(noReliefAlert({ from: 'Claude Code', hit: { kind: 'funds', weekly: false }, when: '', skipped: [] }).text === 'Ningún otro agente pudo seguir con el pedido.', 'aviso del celular sin motivos ni hora');
check([nobody, back, alert.title, alert.text].every((t) => !/\s{2,}|\.\./.test(t)), 'sin espacios dobles ni puntos repetidos');

// === Cupo anotado en el SMO ===
quotaManager.markExhausted('relevo-prueba', Date.now() + 60_000);
check(!quotaManager.isAvailable('relevo-prueba') && quotaManager.exhaustedUntil('relevo-prueba') !== null, 'agotado hasta la hora anunciada');
quotaManager.markExhausted('relevo-prueba-2', Date.now() - 1000);
check(quotaManager.isAvailable('relevo-prueba-2') && quotaManager.exhaustedUntil('relevo-prueba-2') === null, 'una hora ya pasada no lo bloquea');
quotaManager.clear('relevo-prueba');
check(quotaManager.isAvailable('relevo-prueba'), 'clear lo libera');

done();
