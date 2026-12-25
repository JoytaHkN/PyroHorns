/** «Pagos del mes»: la lista de lo que pagas cada mes con su estado, para tickear y ver qué falta. La lupa abre lo obtenido. */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { finTap } from '@/lib/finanzas-haptic';
import { pesos } from '@/lib/finanzas';
import { BILL_STATES, billState, bills, billsOf, dueOf, monthSummary, periodLabel, periodOf, shiftPeriod, tickets, type Bill, type BillTicket } from '@/lib/pagos';
import { runBillMatch } from '@/lib/pagos-sync';
import { uid, useChat } from '@/store/chat';
import { usePalette } from '@/theme/use-palette';
import type { Go } from './tipos';
import { Money } from './ui';

/** Para empezar con un toque: lo más común en Chile. */
export const QUICK_BILLS: { name: string; emoji: string; category: string }[] = [
  { name: 'Luz', emoji: '💡', category: 'Cuentas del hogar' },
  { name: 'Agua', emoji: '💧', category: 'Cuentas del hogar' },
  { name: 'Gas', emoji: '🔥', category: 'Cuentas del hogar' },
  { name: 'Internet', emoji: '🌐', category: 'Cuentas del hogar' },
  { name: 'Celular', emoji: '📱', category: 'Cuentas del hogar' },
  { name: 'Arriendo', emoji: '🏠', category: 'Cuentas del hogar' },
  { name: 'Gastos comunes', emoji: '🏢', category: 'Cuentas del hogar' },
  { name: 'Isapre', emoji: '💊', category: 'Salud' },
  { name: 'Tarjeta de crédito', emoji: '💳', category: 'Otros' },
];

const dayOf = (at: number) => new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });

/** Marca pagado con un toque: valida lo que estaba por validar o, con monto fijo, lo deja pagado a mano. Variable: abre la lupa. */
export function quickTick(bill: Bill, period: string, current: BillTicket | null, go: Go): void {
  if (current?.status === 'por-validar') {
    finTap();
    useChat.getState().saveMoney({ ...current, status: 'pagada' });
    return;
  }
  if (current || !bill.amount) return go({ t: 'pago-ver', billId: bill.id, period });
  finTap();
  const now = Date.now();
  useChat.getState().saveMoney({ id: uid(), type: 'pago-mes', billId: bill.id, period, status: 'pagada', amount: bill.amount, at: periodOf(now) === period ? now : Math.min(now, dueOf(bill, period)), source: 'manual' });
}

export function Pagos({ go }: { go: Go }) {
  const pal = usePalette();
  const records = useChat((s) => s.money);
  const [period, setPeriod] = useState(() => periodOf(Date.now()));
  const now = Date.now();
  const current = periodOf(now);
  // Al abrir, los gastos ya anotados que calzan con un pago quedan por validar.
  useEffect(() => void runBillMatch(), []);
  const list = useMemo(() => billsOf(records, period), [records, period]);
  const all = useMemo(() => tickets(records), [records]);
  const archived = useMemo(() => bills(records, true).filter((b) => b.archived), [records]);
  const sum = useMemo(() => monthSummary(records, period, now), [records, period, now]);
  const rows = list
    .map((b) => ({ bill: b, ...billState(b, all, period, now) }))
    .sort((a, b) => Number(a.state === 'pagada') - Number(b.state === 'pagada') || a.due - b.due);

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Chip label="‹" soft onPress={() => setPeriod(shiftPeriod(period, -1))} />
        <T weight="semibold">{periodLabel(period)}</T>
        <Chip label="›" soft onPress={period < shiftPeriod(current, 1) ? () => setPeriod(shiftPeriod(period, 1)) : undefined} />
      </View>

      {sum.total ? (
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
          <T size={20} weight="bold">{`${sum.paid} de ${sum.total} pagados`}</T>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.line, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round((sum.paid / sum.total) * 100)}%`, height: 8, backgroundColor: pal.ink }} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <View>
              <T size={11} tone="muted">Pagado</T>
              <Money value={sum.paidAmount} size={15} weight="semibold" />
            </View>
            <View>
              <T size={11} tone="muted">Falta</T>
              <Money value={sum.missingAmount} size={15} weight="semibold" />
            </View>
          </View>
          {sum.missingVariable ? <T size={12} tone="muted">{`Más ${sum.missingVariable} ${sum.missingVariable === 1 ? 'pago variable' : 'pagos variables'} sin monto aún.`}</T> : null}
          {sum.toValidate ? <T size={13}>{`🔍 ${sum.toValidate} por validar: toca la lupa para revisar lo que llegó.`}</T> : null}
          {sum.overdue ? <T size={13}>{`🔴 ${sum.overdue} ${sum.overdue === 1 ? 'vencido' : 'vencidos'}.`}</T> : null}
        </Glass>
      ) : (
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
          <T weight="semibold">Tus pagos de cada mes</T>
          <T size={13}>Anota lo que pagas todos los meses (luz, agua, arriendo…) y ve tickeando. Si tu banco avisa el pago, queda «por validar» solo: lo revisas con la lupa.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {QUICK_BILLS.map((q) => (
              <Chip key={q.name} label={`${q.emoji} ${q.name}`} soft onPress={() => go({ t: 'pago', initial: q })} />
            ))}
          </View>
        </Glass>
      )}

      {rows.map(({ bill, state, ticket, due }) => {
        const info = BILL_STATES[state];
        const line =
          ticket
            ? `${state === 'pagada' ? 'Pagado' : 'Llegó'} el ${dayOf(ticket.at)} · ${pesos(ticket.amount)}${ticket.who ? ` · ${ticket.who}` : ''}`
            : `Vence el ${dayOf(due)}${bill.amount ? ` · ${pesos(bill.amount)}` : ' · monto variable'}`;
        return (
          <Glass key={bill.id} style={{ borderRadius: 18, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable onPress={() => go({ t: 'pago-ver', billId: bill.id, period })} accessibilityRole="button" accessibilityLabel={`${bill.name}. ${info.label}. ${line}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T size={24}>{bill.emoji}</T>
                <View style={{ flex: 1 }}>
                  <T weight="semibold" numberOfLines={1}>{bill.name}</T>
                  <T size={12} tone="muted" numberOfLines={2}>{line}</T>
                  <T size={12}>{`${info.emoji} ${info.label}`}</T>
                </View>
              </Pressable>
              {ticket ? <Chip label="🔍" soft onPress={() => go({ t: 'pago-ver', billId: bill.id, period })} /> : null}
              {state !== 'pagada' ? <Chip label={state === 'por-validar' ? '✓ Validar' : '✓'} onPress={() => quickTick(bill, period, ticket, go)} /> : null}
            </View>
          </Glass>
        );
      })}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill primary label="Nuevo pago fijo" icon="plus" onPress={() => go({ t: 'pago' })} />
      </View>
      {archived.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <T size={12} tone="muted">Archivados:</T>
          {archived.map((b) => (
            <Chip key={b.id} label={`${b.emoji} ${b.name}`} soft onPress={() => go({ t: 'pago', initial: b })} />
          ))}
        </View>
      ) : null}
      {sum.total ? <T size={12} tone="muted">✓ marca pagado (con monto variable te pide el monto). La lupa muestra lo que llegó del banco o del correo.</T> : null}
    </View>
  );
}

/** Resumen para el inicio de Finanzas. Nada si aún no hay pagos fijos. */
export function PagosCard({ onOpen }: { onOpen: () => void }) {
  const records = useChat((s) => s.money);
  const now = Date.now();
  const period = periodOf(now);
  const sum = useMemo(() => monthSummary(records, period, now), [records, period, now]);
  if (!sum.total) return null;
  const parts = [`${sum.paid} de ${sum.total} pagados`, sum.missingAmount ? `falta ${pesos(sum.missingAmount)}` : ''].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Pagos del mes: ${parts}`}>
      <Glass raised style={{ borderRadius: 20, padding: 14, gap: 4 }}>
        <T weight="semibold">{`🧾 Pagos de ${periodLabel(period).split(' ')[0]!.toLowerCase()}`}</T>
        <T size={13}>{parts}</T>
        {sum.toValidate ? <T size={13}>{`🔍 ${sum.toValidate} por validar`}</T> : null}
        {sum.overdue ? <T size={13}>{`🔴 ${sum.overdue} ${sum.overdue === 1 ? 'vencido' : 'vencidos'}`}</T> : null}
      </Glass>
    </Pressable>
  );
}
