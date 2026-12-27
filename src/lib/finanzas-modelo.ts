/**
 * Respaldo con un modelo (local o de API) para los avisos del banco que las reglas no entienden (pedido del 2026-12-14, opción B).
 * Puro: cuándo hace falta y qué se le pide.
 */
import { emailText, isMovementNotice, parseBankMail, parsePayment } from './finanzas';

/** Parece un movimiento, pero las reglas no sacaron el monto o el comercio. */
export function needsModel(raw: string): boolean {
  if (!isMovementNotice(raw)) return false;
  // El pago de la tarjeta de crédito no trae comercio, pero las reglas ya lo entienden.
  if (parsePayment(raw)) return false;
  const parsed = parseBankMail(raw);
  return !parsed || !parsed.who.trim();
}

const MAX = 3000;

/** La orden para el modelo: un solo aviso, con la fecha en que llegó, y la respuesta en el mismo JSON que usa «Obtener». */
export function modelPrompt(raw: string, at: number): string {
  const date = new Date(at);
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const text = emailText(raw).replace(/\s+/g, ' ').trim().slice(0, MAX);
  return (
    `Este es un aviso de un banco que recibí el ${stamp}:\n"""\n${text}\n"""\n\n` +
    'Si es un movimiento de dinero (compra, cargo, transferencia, abono, pago), contesta SOLO con un arreglo JSON con un objeto: ' +
    '{"fecha":"AAAA-MM-DD","hora":"HH:MM","tipo":"gasto" o "ingreso","monto":número entero en pesos,"comercio":"nombre del local o de la persona","detalle":"qué se compró, si lo dice","cuenta":"banco"}. ' +
    'Si no hay fecha en el aviso, usa la de recepción. Si no es un movimiento (publicidad, claves, avisos sin monto), contesta []. Sin explicaciones.'
  );
}
