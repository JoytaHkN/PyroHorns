// P104 ampliado (2026-12-27): Antigravity (y cualquier agente del Taller) también dispara el relevo. Su aviso de cupo, la hora
// «Resets in 166h56m21s», el límite con que terminó un turno, el cambio antes de agotarse y los textos del envío directo.
import { check, done } from './helpers';
import { resetFromText } from '@/lib/claude-usage';
import {
  aheadOfLimit,
  claudeWindows,
  claudeDailyWindows,
  codexReachedUntil,
  directFallbackNote,
  directMessage,
  directNote,
  HANDOFF_PREFIX,
  limitFromText,
  mergeCodexUsage,
  nearLimit,
  pendingRequest,
  RELIEF_ORIGINS,
  turnLimit,
} from '@/lib/smo/agent-relief';
import { quotaManager } from '@/lib/smo/quota';
import { AGENT_QUOTA_PROVIDER } from '@/lib/smo/transfer';
import { useAgentCupo } from '@/store/agent-cupo';
import type { AgentItem } from '@/lib/agent-chat';

const now = Date.UTC(2026, 11, 27, 11, 19, 0); // 27-12-2026, 11:19 UTC (la hora de la captura)
const sec = (ms: number) => Math.floor(ms / 1000);
const in166h = sec(now) + 166 * 3600 + 56 * 60 + 21;

// === El aviso real de Antigravity (texto inventado alrededor; el aviso es el de la CLI) ===
const result = 'Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 166h56m21s.';
const exit =
  'Antigravity se cerró (código 3). error: Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 166h56m21s. AGY_ERROR:{"short_error":"RESOURCE_EXHAUSTED (code 429): Individual quota reached. …","status":"RESOURCE_EXH';
const a = limitFromText(result, now);
check(a?.kind === 'plan' && a.category === 'quota_exhausted' && a.resetsAt === in166h, 'el aviso del resultado: cupo del plan, vuelve en 166 h 56 min 21 s');
const b = limitFromText(exit, now);
check(b?.kind === 'plan' && b.resetsAt === in166h, 'el aviso del cierre (con RESOURCE_EXHAUSTED y 429): también cupo del plan, con su hora');
check(limitFromText('RESOURCE_EXHAUSTED (code 429): too many requests per minute', now)?.kind === 'rate', 'un RESOURCE_EXHAUSTED sin el texto del cupo: límite de peticiones');
check(limitFromText('Please upgrade your subscription to increase your limits.', now)?.kind === 'plan', '«upgrade your subscription … limits» solo, también');
check(limitFromText('Antigravity se cerró (código 1). error: no such file', now) === null, 'otro cierre de Antigravity no es límite');

// === «Resets in …» ===
check(resetFromText('Resets in 166h56m21s.', now)?.resetsAt === in166h, '«166h56m21s»');
check(resetFromText('Resets in 2h', now)?.resetsAt === sec(now) + 7200, '«2h»');
check(resetFromText('resets in 45m', now)?.resetsAt === sec(now) + 45 * 60, '«45m»');
check(resetFromText('Resets in 3d4h', now)?.resetsAt === sec(now) + 3 * 86_400 + 4 * 3600, '«3d4h»');
check(resetFromText('Resets in 90s', now)?.resetsAt === sec(now) + 90, 'segundos');
check(resetFromText('Resets in 1 hour and 30 minutes', now)?.resetsAt === sec(now) + 5400, 'con palabras');
check(resetFromText('try again in 2 days 3 hours', now)?.resetsAt === sec(now) + (2 * 24 + 3) * 3600, 'lo de Codex sigue igual');
check(resetFromText('Resets in a while', now) === null && resetFromText('resets in 0m', now) === null, 'sin plazo o plazo cero: nada');
check(resetFromText('resets 8:20pm (UTC)', now)?.resetsAt === sec(Date.UTC(2026, 11, 27, 20, 20)), 'la hora absoluta no cambia');

// === Con qué límite terminó un turno ===
const agyTurn: AgentItem[] = [
  { kind: 'user', id: 'u1', text: 'Revisa el módulo de pagos de prueba' },
  { kind: 'tool', id: 't1', name: 'read_file', detail: '', status: 'done' },
  { kind: 'tool', id: 't2', name: 'run_command', detail: '', status: 'done' },
  { kind: 'note', id: 'n1', text: result },
  { kind: 'note', id: 'n2', text: exit },
];
const t = turnLimit(agyTurn, now);
check(t?.kind === 'plan' && t.resetsAt === in166h, 'el turno de la captura terminó por el cupo de Antigravity');
check(turnLimit(agyTurn.slice(0, 3), now) === null, 'sin aviso de error, no hay límite');
const recovered: AgentItem[] = [
  { kind: 'user', id: 'u', text: 'hola' },
  { kind: 'note', id: 'n', text: 'Rate limit reached (reintentando)' },
  { kind: 'note', id: 'm', text: '429 Too Many Requests' },
  { kind: 'text', id: 'x', text: 'Listo, ya está.' },
];
check(turnLimit(recovered, now) === null, 'un error del que se recuperó (hay texto después) no cuenta');
check(turnLimit([{ kind: 'user', id: 'u', text: 'h' }, { kind: 'note', id: 'n', text: 'Rate limit reached (reintentando)' }], now) === null, '«(reintentando)» no cierra el turno');
check(turnLimit([{ kind: 'user', id: 'u', text: 'h' }, { kind: 'text', id: 'x', text: 'Añadí un manejo del 429 y del rate limit.' }], now) === null, 'lo que el agente escribe nunca se toma por un límite');
const both: AgentItem[] = [{ kind: 'user', id: 'u', text: 'h' }, { kind: 'note', id: 'a', text: '429 Too Many Requests' }, { kind: 'note', id: 'b', text: result }];
check(turnLimit(both, now)?.kind === 'plan', 'con varios avisos, el cupo gana al límite de peticiones');
const earlier: AgentItem[] = [{ kind: 'user', id: 'u0', text: 'antes' }, { kind: 'note', id: 'n0', text: result }, { kind: 'user', id: 'u1', text: 'ahora' }, { kind: 'text', id: 't', text: 'ok' }];
check(turnLimit(earlier, now) === null, 'solo cuenta el último turno');
check(RELIEF_ORIGINS.join() === 'claude,codex,opencode,cloud,agy,dsh' && !RELIEF_ORIGINS.includes('local'), 'disparan el relevo todos menos el Agente local');

// === Antes de agotarse ===
const h = (n: number) => sec(now) + n * 3600;
check(nearLimit([{ percent: 96, resetsAt: h(2), weekly: false }], 95, now)?.percent === 96, 'pasado del umbral');
check(nearLimit([{ percent: 94, resetsAt: h(2), weekly: false }], 95, now) === null, 'por debajo del umbral, nada');
check(nearLimit([{ percent: 99, resetsAt: sec(now) - 10, weekly: false }], 95, now) === null, 'una ventana ya reiniciada no cuenta');
check(nearLimit([{ percent: 99, resetsAt: null, weekly: false }], 95, now) === null, 'sin hora de reinicio no se fía de la cifra');
const two = nearLimit([{ percent: 97, resetsAt: h(2), weekly: false }, { percent: 98, resetsAt: h(100), weekly: true }], 95, now);
check(two?.weekly === true && two.resetsAt === h(100), 'si pasan dos, manda la que más tarda en volver');
const exhausted = aheadOfLimit({ exhaustedUntilMs: now + 3_600_000, windows: [], early: false, threshold: 95, now });
check(exhausted?.reason === 'agotado' && exhausted.hit.resetsAt === sec(now + 3_600_000), 'ya consta agotado: va directo al relevo aunque el cambio anticipado esté apagado');
check(aheadOfLimit({ exhaustedUntilMs: now - 1, windows: [], early: true, threshold: 95, now }) === null, 'un agotado que ya volvió no cuenta');
const early = aheadOfLimit({ exhaustedUntilMs: null, windows: [{ percent: 97, resetsAt: h(1), weekly: false }], early: true, threshold: 95, now });
check(early?.reason === 'umbral' && early.percent === 97 && early.hit.kind === 'plan', 'pasado del umbral con el cambio anticipado: va al relevo');
check(aheadOfLimit({ exhaustedUntilMs: null, windows: [{ percent: 97, resetsAt: h(1), weekly: false }], early: false, threshold: 95, now }) === null, 'con el cambio anticipado apagado, sigue con el mismo');
check(aheadOfLimit({ exhaustedUntilMs: null, windows: [{ percent: 97, resetsAt: h(1), weekly: false }], early: true, threshold: 98, now }) === null, 'el umbral elegido manda');
const cw = claudeWindows({ fiveHour: { percent: 40, resetsAt: h(1) }, week: { percent: 96, resetsAt: h(50) } });
check(cw.length === 2 && cw[1]!.weekly && nearLimit(cw, 95, now)?.weekly === true && claudeWindows(null).length === 0, 'las ventanas de Claude Code (5 h y semanal)');
const dailyOnly = claudeDailyWindows({ fiveHour: { percent: 96, resetsAt: h(1) } });
check(dailyOnly.length === 1 && !dailyOnly[0]!.weekly && nearLimit(claudeDailyWindows({ fiveHour: { percent: 94, resetsAt: h(1) } }), 95, now) === null, 'el relevo anticipado de Claude usa solo el cupo activo de 5 horas');
check(nearLimit(claudeDailyWindows({ fiveHour: { percent: 94, resetsAt: h(1) }, week: { percent: 99, resetsAt: h(50) } } as Parameters<typeof claudeDailyWindows>[0]), 95, now) === null, 'el cupo semanal no dispara el relevo anticipado');

// === Lo que Codex publica de su cupo (`account/rateLimits/updated`, forma de la 0.175) ===
const snap = (over: Record<string, unknown>) => ({ rateLimits: { limitId: 'codex', limitName: null, normalModelSlug: null, primary: null, secondary: null, credits: null, individualLimit: null, spendControlReached: null, planType: 'plus', rateLimitReachedType: null, ...over } });
let usage = mergeCodexUsage(null, snap({ primary: { usedPercent: 62, windowDurationMins: 300, resetsAt: h(3) }, secondary: { usedPercent: 30, windowDurationMins: 10080, resetsAt: h(90) } }), now);
check(usage?.primary?.percent === 62 && usage.secondary?.weekly === true && !usage.primary.weekly, 'ventana de 5 h y semanal');
usage = mergeCodexUsage(usage, snap({ primary: { usedPercent: 96, windowDurationMins: 300, resetsAt: h(3) } }), now);
check(usage?.primary?.percent === 96 && usage.secondary?.percent === 30, 'un aviso parcial no borra la otra ventana');
check(mergeCodexUsage(usage, snap({ limitId: 'codex_otro_modelo', primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: h(1) } }), now) === usage, 'el cupo de otro modelo no decide');
check(mergeCodexUsage(usage, { nada: 1 }, now) === usage && mergeCodexUsage(null, null, now) === null, 'avisos sin cupo no cambian nada');
check(nearLimit([usage?.primary, usage?.secondary], 95, now)?.percent === 96, 'Codex al 96 %: pasa del umbral');
check(codexReachedUntil(usage, snap({}), now) === null, 'sin «alcanzado», no se anota agotado');
const full = mergeCodexUsage(usage, snap({ primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: h(3) }, rateLimitReachedType: 'rate_limit_reached' }), now);
check(codexReachedUntil(full, snap({ rateLimitReachedType: 'rate_limit_reached' }), now) === h(3) * 1000, '«alcanzado»: agotado hasta que vuelva la ventana llena');

// === Textos del envío directo ===
const when = 'Se reinicia el domingo a las 10:15 (en 7 días)';
const dn = directNote({ from: 'Antigravity', ahead: { reason: 'agotado', hit: { kind: 'plan', category: 'quota_exhausted', resetsAt: in166h, weekly: false } }, when, to: 'Codex', model: 'su modelo por defecto' });
check(dn === `Antigravity no tiene cupo. ${when}. Tu mensaje va directo a Codex · su modelo por defecto. No vuelve solo: para regresar a Antigravity, elígelo en el selector de agente.`, 'aviso del envío directo');
const un = directNote({ from: 'Claude Code', ahead: { reason: 'umbral', percent: 96, hit: { kind: 'plan', category: 'quota_exhausted', resetsAt: h(2), weekly: true } }, when: '', to: 'Codex', model: 'x' });
check(un.startsWith('Claude Code va en el 96 % de su cupo semanal. Para no cortarse a la mitad, tu mensaje va a Codex · x.'), 'aviso del cambio anticipado');
const fb = directFallbackNote({ from: 'Antigravity', ahead: { reason: 'agotado', hit: { kind: 'plan', category: 'quota_exhausted', resetsAt: null, weekly: false } }, when: '', skipped: [{ name: 'Codex', why: 'sin sesión iniciada' }] });
check(fb === 'Antigravity no tiene cupo. Como ningún otro agente puede seguir ahora: Codex (sin sesión iniciada), lo intento igual con Antigravity.', 'nadie puede: va igual al elegido, y se dice por qué');
check(!/\s{2,}|\.\./.test(dn + un + fb), 'sin espacios dobles ni puntos repetidos');
const long = `Haz esto: ${'paso '.repeat(300)}y usa password=hunter22 al final`;
const dm = directMessage({ from: 'Antigravity', ahead: { reason: 'agotado' }, request: long, project: '/workspace/demo' });
check(dm.startsWith(`${HANDOFF_PREFIX} Antigravity no tiene cupo ahora; sigues tú`) && dm.includes('/workspace/demo') && dm.includes('git status'), 'el relevo sabe por qué, dónde y que revise el estado');
check(dm.includes('paso '.repeat(300).trim()) && dm.includes('y usa password=[oculto] al final'), 'recibe el pedido completo (sin recortar) y sin contraseñas');
check(pendingRequest([{ kind: 'user', id: 'u', text: long }, { kind: 'user', id: 'h', text: dm }]) === long, 'si ese relevo también choca, el pedido pendiente es el tuyo');

// === Cupo anotado y recordado ===
check(AGENT_QUOTA_PROVIDER.agy === 'antigravity' && AGENT_QUOTA_PROVIDER.codex === 'codex', 'Antigravity y Codex llevan su propia clave de cupo (no la de Gemini ni la de OpenAI)');
useAgentCupo.getState().mark('antigravity', Date.now() + 60_000);
check(!quotaManager.isAvailable('antigravity') && quotaManager.isAvailable('google') && !!useAgentCupo.getState().until.antigravity, 'Antigravity agotado no frena a Gemini por API');
useAgentCupo.getState().mark('viejo', Date.now() - 1);
check(!('viejo' in useAgentCupo.getState().until), 'lo que ya volvió no se guarda');
useAgentCupo.getState().forget('antigravity');
check(quotaManager.isAvailable('antigravity') && !('antigravity' in useAgentCupo.getState().until), '«Intentar igual» lo libera');

done();
