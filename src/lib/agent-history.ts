/**
 * El historial del agente del Taller (nube y local) solo crecía: cada turno suma hasta 40 pasos con salidas de herramientas de
 * miles de caracteres y se reenvía entero en cada petición. Aquí se acota EN SITIO (la misma lista que guarda `store/agent.ts`),
 * así que también libera memoria. Sin tocar el formato de los mensajes ni el contrato con el proveedor.
 */
import type { WireMsg } from './cloud-agent';
import type { LocalMsg } from './local-agent';

/** Presupuesto del historial de nube, en caracteres (≈ 25 000 tokens). */
export const WIRE_BUDGET_CHARS = 100_000;
/** Pollinations sin clave (Classic API) admite 16 000 caracteres contando mensajes y herramientas: dejamos margen. */
export const POLLINATIONS_FREE_BUDGET_CHARS = 14_500;
/** Las salidas de herramientas más recientes se conservan enteras (salvo con un presupuesto muy ajustado). */
const RECENT_TOOLS = 6;
const TOOL_KEEP_CHARS = 500;
const CUT_NOTE = '\n… (salida recortada para no alargar cada petición)';

/** Presupuesto total (mensajes + system + herramientas) según proveedor y si tiene clave. */
export const budgetForProvider = (providerId: string, hasKey: boolean): number =>
  providerId === 'pollinations' && !hasKey ? POLLINATIONS_FREE_BUDGET_CHARS : WIRE_BUDGET_CHARS;

/** P105 (regla 4 del plan SMO-Go): tope de tokens del historial enviado en cada turno del Taller (≈ 3,2 letras por token; 0 o menos = sin tope). */
export const TALLER_TOKENS_POR_DEFECTO = 32_000;
export const presupuestoConTope = (budgetChars: number, maxTokens?: number): number =>
  maxTokens && maxTokens > 0 ? Math.min(budgetChars, Math.floor(maxTokens * 3.2)) : budgetChars;

const wireSize = (m: WireMsg) =>
  (m.content?.length ?? 0) + (m.reasoning_content?.length ?? 0) + (m.tool_calls?.reduce((n, c) => n + (c.function.arguments?.length ?? 0), 0) ?? 0);

/** Recorta primero las salidas viejas de herramientas (el mensaje se queda, para no romper el emparejamiento con su llamada) y,
 *  si aún pasa del presupuesto, descarta turnos completos desde el más antiguo. El último turno se conserva siempre.
 *  `overheadChars` suma lo fijo que viaja junto al historial (`system` y `tools`). */
export function trimWireHistory(messages: WireMsg[], budget = WIRE_BUDGET_CHARS, overheadChars = 0): void {
  let total = overheadChars + messages.reduce((n, m) => n + wireSize(m), 0);
  if (total <= budget) return;
  const trimTool = (m: WireMsg) => {
    if (m.content && m.content.length > TOOL_KEEP_CHARS + CUT_NOTE.length) {
      total -= m.content.length;
      m.content = m.content.slice(0, TOOL_KEEP_CHARS) + CUT_NOTE;
      total += m.content.length;
    }
  };
  const tools = messages.map((m, i) => (m.role === 'tool' ? i : -1)).filter((i) => i >= 0);
  for (const i of tools.slice(0, Math.max(0, tools.length - RECENT_TOOLS))) trimTool(messages[i]!);
  // Un turno empieza en un mensaje del usuario: quitarlo entero deja siempre pares llamada/resultado completos.
  while (total > budget) {
    const turns = messages.map((m, i) => (m.role === 'user' ? i : -1)).filter((i) => i >= 0);
    if (turns.length < 2) break;
    const dropped = messages.splice(0, turns[1]!);
    total -= dropped.reduce((n, m) => n + wireSize(m), 0);
  }
  // Con presupuestos muy chicos (p. ej. Pollinations sin clave), recorta también las salidas recientes si sigue sin caber.
  if (total > budget) {
    for (const i of messages.map((m, idx) => (m.role === 'tool' ? idx : -1)).filter((idx) => idx >= 0)) {
      if (total <= budget) break;
      trimTool(messages[i]!);
    }
  }
}

/** Historial guardado del agente local: la petición ya se ajusta con `fitBudget`; esto acota lo que se retiene en memoria. */
export const LOCAL_STORED_CHARS = 64_000;
export function trimLocalHistory(messages: LocalMsg[], budget = LOCAL_STORED_CHARS): void {
  const size = () => messages.reduce((n, m) => n + m.content.length, 0);
  // Como `fitBudget`: el pedido original (primer mensaje) y los dos últimos se conservan siempre.
  while (size() > budget && messages.length > 3) messages.splice(1, 1);
}
