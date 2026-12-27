import { POLLINATIONS_FREE_BUDGET_CHARS, WIRE_BUDGET_CHARS, budgetForProvider, trimLocalHistory, trimWireHistory } from '@/lib/agent-history';
import type { LocalMsg } from '@/lib/local-agent';
import type { WireMsg } from '@/lib/cloud-agent';
import { check, done } from './helpers';

const big = 'x'.repeat(9000);
/** Un turno del agente: el usuario pide, el modelo llama a N herramientas y recibe sus salidas. */
const turn = (n: number, tools: number): WireMsg[] => {
  const out: WireMsg[] = [{ role: 'user', content: `pedido ${n}` }];
  for (let i = 0; i < tools; i++) {
    out.push({ role: 'assistant', content: null, tool_calls: [{ id: `c${n}-${i}`, type: 'function', function: { name: 'run', arguments: '{"cmd":"ls"}' } }] });
    out.push({ role: 'tool', tool_call_id: `c${n}-${i}`, content: big });
  }
  out.push({ role: 'assistant', content: `listo ${n}` });
  return out;
};
const size = (m: WireMsg[]) => m.reduce((a, x) => a + (x.content?.length ?? 0), 0);

// Con poco historial no se toca nada.
const small = [...turn(1, 1)];
const before = JSON.stringify(small);
trimWireHistory(small);
check(JSON.stringify(small) === before, 'historial pequeño: sin cambios');

// Sesión larga: 12 turnos × 10 herramientas × 9 000 caracteres ≈ 1 MB. Queda acotada y sigue siendo válida.
const long: WireMsg[] = [];
for (let n = 1; n <= 12; n++) long.push(...turn(n, 10));
check(size(long) > 1_000_000, 'la prueba parte de más de un millón de caracteres');
trimWireHistory(long);
check(size(long) <= WIRE_BUDGET_CHARS * 1.2, 'la sesión larga queda dentro del presupuesto');
check(long[0]!.role === 'user', 'el historial recortado empieza por un mensaje del usuario');
check(long.at(-1)!.content === 'listo 12', 'se conserva el último turno');
// Emparejamiento: cada resultado de herramienta conserva su llamada.
const calls = new Set(long.flatMap((m) => m.tool_calls?.map((c) => c.id) ?? []));
check(long.filter((m) => m.role === 'tool').every((m) => calls.has(m.tool_call_id!)), 'cada resultado conserva su llamada');
// Las salidas más recientes siguen enteras.
const tools = long.filter((m) => m.role === 'tool');
check(tools.slice(-6).every((m) => m.content === big), 'las 6 salidas más recientes siguen completas');

// Un único turno enorme: no se descarta (es el actual), pero sus salidas viejas se recortan.
const single = turn(1, 40);
trimWireHistory(single);
check(single[0]!.content === 'pedido 1' && size(single) < 40 * 9000, 'un solo turno enorme: se conserva y se recortan salidas viejas');

// Agente local: se conserva el pedido original y los últimos mensajes.
const local: LocalMsg[] = [{ role: 'user', content: 'pedido original' }];
for (let i = 0; i < 40; i++) local.push({ role: i % 2 ? 'user' : 'assistant', content: 'y'.repeat(3000) });
trimLocalHistory(local);
check(local[0]!.content === 'pedido original' && local.reduce((a, m) => a + m.content.length, 0) <= 64_000 + 3000, 'agente local: acotado y con el pedido original');
const short: LocalMsg[] = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }];
trimLocalHistory(short);
check(short.length === 2, 'agente local: pocos mensajes, sin cambios');

// Presupuesto por proveedor y recorte contando system + herramientas.
check(budgetForProvider('pollinations', false) === POLLINATIONS_FREE_BUDGET_CHARS && budgetForProvider('pollinations', true) === WIRE_BUDGET_CHARS, 'Pollinations sin clave usa presupuesto corto; con clave, el normal');
const tight = turn(1, 3);
trimWireHistory(tight, POLLINATIONS_FREE_BUDGET_CHARS, 4000);
check(size(tight) < 3 * 9000 && size(tight) + 4000 <= POLLINATIONS_FREE_BUDGET_CHARS, 'con presupuesto ajustado recorta salidas recientes hasta caber');
done();
