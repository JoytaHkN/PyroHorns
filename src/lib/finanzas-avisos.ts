/** Avisos y widget de Finanzas: qué se programa según lo que anotaste y tus ajustes. La parte pura se prueba; `sync*` habla con Android. */
import { cancelNotice, scheduleNotice, setFinanceWidget } from '@pyrohorns/llama/src/automations';
import { parseTime } from '@/lib/automations';
import { accounts, balance, loans, nextDue, remaining, type Loan } from '@/lib/cuentas';
import { pesos, type MoneyRecord } from '@/lib/finanzas';
import { billNotices } from '@/lib/pagos';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';

export interface Notice {
  id: string;
  title: string;
  text: string;
  at: number;
  daily: boolean;
  route: string;
}

export interface Prefs {
  eveningNudge: boolean;
  nudgeTime: string;
  balanceCheck: boolean;
  checkTime: string;
  dueReminders: boolean;
  /** AAAA-MM-DD de la última revisión de saldos. */
  lastCheck: string;
}

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** La próxima vez que dan esas «HH:MM»; si `skipToday`, no antes de mañana. null si la hora no es válida. */
export function nextAt(time: string, now: Date, skipToday: boolean): number | null {
  const t = parseTime(time);
  if (!t) return null;
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), t.hour, t.minute, 0, 0);
  if (skipToday || at.getTime() <= now.getTime() + 30_000) at.setDate(at.getDate() + 1);
  return at.getTime();
}

/** ¿Anotaste algo hoy? (cualquier movimiento, transferencia o ajuste con fecha de hoy). */
export function wroteToday(records: MoneyRecord[], now: Date): boolean {
  const today = key(now);
  return records.some((r) => (r.type === 'mov' || r.type === 'transfer' || r.type === 'ajuste') && key(new Date(r.at)) === today);
}

/** El vencimiento de un préstamo, a las 9 de la mañana de ese día (si ya pasó, no se avisa). */
export function dueNotice(loan: Loan, now: Date): Notice | null {
  const due = nextDue(loan);
  if (!due || loan.closed) return null;
  const d = new Date(due);
  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0, 0).getTime();
  if (at <= now.getTime() + 30_000) return null;
  const mine = loan.direction === 'debo';
  return { id: `fin-venc-${loan.id}`, title: mine ? 'Vence lo que debes' : 'Vence un préstamo', text: `${loan.person}: ${mine ? 'debes' : 'te debe'} ${pesos(remaining(loan))}`, at, daily: false, route: '/finanzas' };
}

/** Todos los avisos que corresponden ahora. */
export function planned(records: MoneyRecord[], p: Prefs, now: Date): Notice[] {
  const out: Notice[] = [];
  if (p.eveningNudge) {
    const at = nextAt(p.nudgeTime, now, wroteToday(records, now));
    if (at) out.push({ id: 'fin-noche', title: 'Finanzas', text: '¿Anotaste tus gastos de hoy?', at, daily: true, route: '/finanzas' });
  }
  if (p.balanceCheck && accounts(records).length) {
    const at = nextAt(p.checkTime, now, p.lastCheck === key(now));
    if (at) out.push({ id: 'fin-saldos', title: 'Finanzas', text: 'Revisa que tus saldos coinciden con tu banco.', at, daily: true, route: '/finanzas' });
  }
  if (p.dueReminders) for (const l of loans(records)) {
    const n = dueNotice(l, now);
    if (n) out.push(n);
  }
  // «Pagos del mes» sin pagar: dos días antes del vencimiento (o el mismo día, si ya pasó esa hora).
  if (p.dueReminders) out.push(...billNotices(records, now));
  return out;
}

/** Lo que muestra el widget: lo gastado hoy y el saldo de las cuentas (en puntos si se ocultan los saldos). */
export function widgetTexts(records: MoneyRecord[], hide: boolean, now: Date): { spent: string; balance: string; day: string } {
  const today = key(now);
  let spent = 0;
  for (const r of records) if (r.type === 'mov' && r.kind === 'gasto' && key(new Date(r.at)) === today) spent += r.amount + (r.extra ?? 0);
  for (const r of records) if (r.type === 'transfer' && r.charge && key(new Date(r.at)) === today) spent += r.charge;
  const list = accounts(records);
  const total = list.reduce((n, a) => n + balance(a.id, records), 0);
  return { spent: hide ? '••••••' : pesos(spent), balance: list.length ? (hide ? 'Saldo ••••••' : `Saldo ${pesos(total)}`) : 'Crea tus cuentas en Finanzas', day: `Hoy · ${now.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}` };
}

/** Programa los avisos y quita los que ya no corresponden. Llamar cuando cambien los movimientos o los ajustes. */
export function syncNotices(now = new Date()): void {
  const f = useFinanzas.getState();
  const list = planned(useChat.getState().money, f, now);
  const ids = new Set(list.map((n) => n.id));
  for (const id of f.noticeIds) if (!ids.has(id)) cancelNotice(id);
  for (const n of list) scheduleNotice(n.id, n.title, n.text, n.at, n.daily, n.route);
  if (f.noticeIds.length !== ids.size || [...ids].some((id) => !f.noticeIds.includes(id))) f.set({ noticeIds: [...ids] });
}

export function syncWidget(now = new Date()): void {
  const t = widgetTexts(useChat.getState().money, useFinanzas.getState().hide, now);
  setFinanceWidget(t.spent, t.balance, t.day);
}

/** Refresca avisos y widget de una vez. Para que el coordinador la conecte en `_layout.tsx`/`startup.ts`. */
export function refreshFinanceSurfaces(): void {
  syncNotices();
  syncWidget();
}
