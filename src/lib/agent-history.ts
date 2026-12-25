/**
 * El historial del agente del Taller (nube y local) solo crecía: cada turno suma hasta 40 pasos con salidas de herramientas de
 * miles de caracteres y se reenvía entero en cada petición. Aquí se acota EN SITIO (la misma lista que guarda `store/agent.ts`),
 * así que también libera memoria. Sin tocar el formato de los mensajes ni el contrato con el proveedor.
 */
import type { WireMsg } from './cloud-agent';
import type { LocalMsg } from './local-agent';

/** Presupuesto del historial de nube, en caracteres (≈ 25 000 tokens). */
export const WIRE_BUDGET_CHARS = 100_000;
/** Las salidas de herramientas más recientes se conservan enteras. */
const RECENT_TOOLS = 6;
const TOOL_KEEP_CHARS = 500;
const CUT_NOTE = '\n… (salida recortada para no alargar cada petición)';

const wireSize = (m: WireMsg) =>
  (m.content?.length ?? 0) + (m.reasoning_content?.length ?? 0) + (m.tool_calls?.reduce((n, c) => n + (c.function.arguments?.length ?? 0), 0) ?? 0);

/** Recorta primero las salidas viejas de herramientas (el mensaje se queda, para no romper el emparejamiento con su llamada) y,
 *  si aún pasa del presupuesto, descarta turnos completos desde el más antiguo. El último turno se conserva siempre. */
export function trimWireHistory(messages: WireMsg[], budget = WIRE_BUDGET_CHARS): void {
  let total = messages.reduce((n, m) => n + wireSize(m), 0);
  if (total <= budget) return;
  const tools = messages.map((m, i) => (m.role === 'tool' ? i : -1)).filter((i) => i >= 0);
  for (const i of tools.slice(0, Math.max(0, tools.length - RECENT_TOOLS))) {
    const m = messages[i]!;
    if (m.content && m.content.length > TOOL_KEEP_CHARS + CUT_NOTE.length) {
      total -= m.content.length;
      m.content = m.content.slice(0, TOOL_KEEP_CHARS) + CUT_NOTE;
      total += m.content.length;
    }
  }
  // Un turno empieza en un mensaje del usuario: quitarlo entero deja siempre pares llamada/resultado completos.
  while (total > budget) {
    const turns = messages.map((m, i) => (m.role === 'user' ? i : -1)).filter((i) => i >= 0);
    if (turns.length < 2) return;
    const dropped = messages.splice(0, turns[1]!);
    total -= dropped.reduce((n, m) => n + wireSize(m), 0);
  }
}

/** Historial guardado del agente local: la petición ya se ajusta con `fitBudget`; esto acota lo que se retiene en memoria. */
export const LOCAL_STORED_CHARS = 64_000;
export function trimLocalHistory(messages: LocalMsg[], budget = LOCAL_STORED_CHARS): void {
  const size = () => messages.reduce((n, m) => n + m.content.length, 0);
  // Como `fitBudget`: el pedido original (primer mensaje) y los dos últimos se conservan siempre.
  while (size() > budget && messages.length > 3) messages.splice(1, 1);
}
