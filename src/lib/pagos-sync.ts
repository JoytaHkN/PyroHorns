/**
 * «Pagos del mes» con la sincronización del banco: lo que se obtuvo de cada aviso o correo se recuerda un rato (en memoria) y, al
 * terminar de leer, los gastos que calzan con un pago del mes quedan «por validar» con esa evidencia. Nunca se dan por pagados solos.
 */
import { diag } from '@/lib/diag-log';
import { uid, useChat } from '@/store/chat';
import { pendingMatches, tickets, type Evidence } from './pagos';

type Known = { evidence: Evidence; text: string };
/** Evidencia de los movimientos anotados en esta sesión (los últimos; la base no guarda los correos). */
const recent = new Map<string, Known>();
const MAX_RECENT = 300;

export function rememberEvidence(movementId: string, known: Known): void {
  recent.set(movementId, known);
  if (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value!);
}

/** Crea los tickets «por validar» que falten. Devuelve cuántos. Llamar con la base abierta. */
export function runBillMatch(now = Date.now()): number {
  const found = pendingMatches(useChat.getState().money, now, (id) => recent.get(id), uid);
  for (const t of found) useChat.getState().saveMoney(t);
  if (found.length) diag('pagos', 'por_validar', { nuevos: found.length });
  return found.length;
}

/**
 * El mismo movimiento llegó otra vez (primero la notificación y después el correo, que trae asunto y adjuntos): si lo nuevo es un correo,
 * pasa a ser la evidencia, también la del pago que ya estaba por validar o validado con la notificación.
 */
export function upgradeEvidence(movementId: string, known: Known): void {
  if (known.evidence.source !== 'correo') return;
  if (recent.get(movementId)?.evidence.source !== 'correo') rememberEvidence(movementId, known);
  const store = useChat.getState();
  for (const t of tickets(store.money)) {
    if (t.movementId === movementId && t.evidence?.source !== 'correo') store.saveMoney({ ...t, source: 'correo', evidence: known.evidence });
  }
}
