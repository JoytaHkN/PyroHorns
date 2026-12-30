import { addLifetimeSpent, addProjectSpent, addResult, spentText, current, mergeLimits, modelsFrom, noSpent, resetText, thousands, totalSpent } from '@/lib/claude-usage';
import { agentScript, applyLine, emptyAgent } from '@/lib/agent-chat';
import { scriptsOf } from '@/lib/project-actions';
import { check, done } from './helpers';

// La forma real que envió Claude Code 2.1.330.
const info = { status: 'allowed_warning', resetsAt: 1796938200, rateLimitType: 'five_hour', utilization: 0.91, unifiedWindows: { five_hour: { utilization: 0.91, resetsAt: 1796938200 }, seven_day: { utilization: 0.4, resetsAt: 1797364800 } } };
const limits = mergeLimits(null, info, 5)!;
check(limits.fiveHour?.percent === 91 && limits.week?.percent === 40 && limits.fiveHour.resetsAt === 1796938200, 'límites de 5 horas y semana');
check(mergeLimits(limits, { rateLimitType: 'five_hour', utilization: 0.2 }, 6)!.week?.percent === 40, 'un aviso de una sola ventana conserva la otra');
check(mergeLimits(limits, {}, 7) === limits, 'sin datos no cambia');
check(current(limits.fiveHour, 1796938300_000)?.percent === 0 && current(limits.fiveHour, 1796938000_000)?.percent === 91, 'una ventana ya reiniciada vale cero');
const a = addResult(noSpent, { total_cost_usd: 0.5, usage: { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 4 } });
const b = addResult(a, { total_cost_usd: 0.7, usage: { output_tokens: 6 } });
const c = addResult(b, { total_cost_usd: 0.1, usage: {} });
check(a.read === 152 && b.written === 10 && Math.abs(b.cost - 0.7) < 1e-9 && Math.abs(c.cost - 0.8) < 1e-9 && c.turns === 3, `el costo acumulado no se cuenta dos veces ${JSON.stringify(c)}`);
const sum = totalSpent({ p1: b, p2: { read: 50, written: 20, cost: 1.25, turns: 2, processCost: 1.25 } });
check(sum.read === 202 && sum.written === 30 && Math.abs(sum.cost - 1.95) < 1e-9 && sum.turns === 4, 'totalSpent suma el consumo de todos los chats');
const lifetime = addLifetimeSpent({ read: 202, written: 30, cost: 1.95, turns: 4 }, b, { ...b, read: 300, written: 40, cost: 1.8, turns: 5 });
check(lifetime.read === 350 && lifetime.written === 60 && Math.abs(lifetime.cost - 3.05) < 1e-9 && lifetime.turns === 7, 'el total acumulado suma solo el nuevo consumo del proceso');
check(modelsFrom([{ value: 'default' }, { value: 'opus', displayName: 'Opus' }, { value: "x'; rm", displayName: 'malo' }]).map((m) => m.value).join() === 'opus', 'modelos de la cuenta, sin nada raro');
check(resetText(3600, 0).includes('en 1 h 0 min') && resetText(null, 0) === '', 'cuándo se reinicia');
check(thousands(48200) === '48,2 mil' && thousands(900) === '900', 'miles');
check(thousands(175_984_900) === '176 M' && thousands(1_462_800) === '1,5 M' && thousands(999_960) === '1 M' && thousands(12_300_000) === '12 M' && thousands(999_940) === '999,9 mil', 'millones: sin «175984,9 mil»');
check(agentScript('/w', { access: 'ask', model: 'claude-x[1m]' }).includes("--model 'claude-x[1m]'"), 'el modelo va citado');
let state = applyLine(emptyAgent, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Task', input: { description: 'revisar' } }] } }));
state = applyLine(state, JSON.stringify({ type: 'assistant', parent_tool_use_id: 't1', message: { content: [{ type: 'text', text: 'pensando' }, { type: 'tool_use', id: 's1', name: 'Read', input: { file_path: '/a' } }] } }));
const card = state.items[0] as { steps?: string[] };
check(state.items.length === 1 && card.steps?.join() === 'Read · /a', 'lo del subagente queda en su tarjeta');
check(scriptsOf('{"scripts":{"dev":"vite","mal;o":"x","n":3}}').map((s) => s.name).join() === 'dev' && scriptsOf('no').length === 0, 'órdenes del proyecto');
// Pedido del 2026-12-30: cada proyecto lleva su propio total, que no baja con una conversación nueva.
{
  const z = { ...noSpent };
  const uno = { ...noSpent, read: 100, written: 10, cost: 0.5, turns: 1 };
  let p = addProjectSpent({}, '/workspace/a', z, uno);
  p = addProjectSpent(p, '/workspace/b', z, { ...noSpent, read: 7, written: 1, cost: 0.1, turns: 1 });
  // Conversación nueva en «a»: su `spent` vuelve a cero, pero el total del proyecto sigue sumando.
  p = addProjectSpent(p, '/workspace/a', z, { ...noSpent, read: 50, written: 5, cost: 0.25, turns: 1 });
  check(p['/workspace/a']!.read === 150 && p['/workspace/a']!.turns === 2 && Math.abs(p['/workspace/a']!.cost - 0.75) < 1e-9, 'el total del proyecto no baja con una conversación nueva');
  check(p['/workspace/b']!.read === 7 && p['/workspace/b']!.cost === 0.1, 'cada proyecto suma solo lo suyo');
  // Primera vez: parte de lo que ya tenía la conversación abierta.
  const q = addProjectSpent({}, '/workspace/c', uno, { ...uno, read: 130, turns: 2 });
  check(q['/workspace/c']!.read === 130 && q['/workspace/c']!.turns === 2, 'la primera vez cuenta lo de la conversación abierta');
  check(spentText(undefined) === 'Aún sin respuestas' && spentText(p['/workspace/b']).endsWith('US$0,10'), 'texto del consumo');
}
done();
