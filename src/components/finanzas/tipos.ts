import type { Account, Asset, Loan, Transfer } from '@/lib/cuentas';
import type { MoneyKind, Movement } from '@/lib/finanzas';
import type { Bill } from '@/lib/pagos';

/** Qué formulario está abierto en Finanzas. */
export type Form =
  | { t: 'mov'; initial: Partial<Movement> & { kind: MoneyKind } }
  | { t: 'transfer'; initial?: Transfer }
  | { t: 'ajuste'; account?: string }
  | { t: 'cuenta'; initial?: Account }
  | { t: 'activo'; initial?: Asset }
  | { t: 'prestamo'; initial?: Loan }
  | { t: 'prestamo-ver'; id: string }
  | { t: 'pago'; initial?: Partial<Bill> }
  | { t: 'pago-ver'; billId: string; period: string };

export type Go = (form: Form) => void;
