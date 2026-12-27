/**
 * El aviso del banco de que se pagó la tarjeta de crédito, anotado en Finanzas (P106): una transferencia de la cuenta de donde salió la plata a
 * la tarjeta, así su cupo disponible sube y el pago no cuenta como gasto. Aquí solo se guarda; qué hacer lo decide `planCardPayment` (puro).
 */
import { planCardPayment, type PaymentPlan } from '@/lib/cuentas';
import type { CardPayment } from '@/lib/finanzas';
import { uid, useChat } from '@/store/chat';

/** Anota el pago (o completa el que ya estaba) y dice qué hizo. Con `repeat` no toca nada. */
export function savePayment(payment: CardPayment, at: number): PaymentPlan {
  const plan = planCardPayment(useChat.getState().money, payment, at, uid());
  if (plan.action !== 'repeat') useChat.getState().saveMoney(plan.transfer);
  return plan;
}
