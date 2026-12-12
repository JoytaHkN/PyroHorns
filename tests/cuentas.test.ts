// Cuentas, transferencias, ajustes, préstamos y patrimonio (la idea de Tally, solo pesos chilenos).
import { accountFor, accounts, adjustmentFor, balance, drawsLeft, netWorth, nextDue, overdraws, overpaid, remaining, type Account, type Loan } from '@/lib/cuentas';
import { summarize, movements, type MoneyRecord, type Movement } from '@/lib/finanzas';
import { check, done } from './helpers';

const acc = (id: string, over: Partial<Account> = {}): Account => ({ id, type: 'cuenta', name: id, kind: 'banco', start: 0, order: 0, ...over });
const mov = (over: Partial<Movement>): Movement => ({ id: String(Math.random()), type: 'mov', kind: 'gasto', amount: 1000, category: 'Otros', who: '', account: '', at: new Date(2026, 11, 5).getTime(), ...over });
const day = (d: number) => new Date(2026, 11, d).getTime();

const base: MoneyRecord[] = [
  acc('banco', { start: 100000, name: 'Banco de Chile' }),
  acc('efectivo', { kind: 'efectivo', start: 20000, order: 1 }),
  acc('tarjeta', { kind: 'credito', start: 0, order: 2, name: 'CMR' }),
  mov({ accountId: 'banco', amount: 30000 }),
  mov({ accountId: 'banco', kind: 'ingreso', amount: 50000 }),
  mov({ accountId: 'banco', amount: 10000, extra: 1900 }),
  mov({ accountId: 'tarjeta', amount: 40000 }),
  mov({ amount: 5000 }),
];
check(balance('banco', base) === 100000 - 30000 + 50000 - 11900, 'el saldo suma ingresos y resta gastos con su cargo');
check(balance('efectivo', base) === 20000 && balance('nada', base) === 0, 'sin movimientos queda el saldo inicial; una cuenta que no existe vale 0');
check(balance('tarjeta', base) === -40000, 'la tarjeta de crédito queda debiendo');
check(accounts(base).map((a) => a.id).join() === 'banco,efectivo,tarjeta', 'cuentas en su orden');

const withTransfer: MoneyRecord[] = [...base, { id: 't', type: 'transfer', from: 'banco', to: 'efectivo', amount: 20000, charge: 500, at: day(6) }];
check(balance('banco', withTransfer) === 108100 - 20500 && balance('efectivo', withTransfer) === 40000, 'transferencia: sale con su cargo y entra completa');
const summed = summarize(movements(withTransfer), new Date(2026, 11, 1));
check(summed.spent === 30000 + 11900 + 40000 + 5000 && summed.byCategory.find(([c]) => c === 'Otros')?.[1] === 86900, 'la transferencia no cuenta como gasto y el cargo del gasto sí');

const fix = adjustmentFor('efectivo', 15000, base);
check(fix === -5000, 'ajuste: la diferencia con lo que de verdad hay');
check(balance('efectivo', [...base, { id: 'a', type: 'ajuste', account: 'efectivo', diff: fix, at: day(7) }]) === 15000, 'con el ajuste el saldo coincide');

check(overdraws('efectivo', -25000, base) && !overdraws('efectivo', -20000, base) && !overdraws('tarjeta', -9e6, base) && !overdraws('banco', 100, base), 'aviso de sobregiro: no vale para tarjetas ni para ingresos');
check(accountFor(base, 'banco de chile')?.id === 'banco' && accountFor(base, 'Santander') === undefined && accountFor(base, '') === undefined, 'un aviso del banco cae en la cuenta del mismo nombre');

// Préstamos.
const borrowed: Loan = {
  id: 'l1', type: 'prestamo', person: 'Ana', direction: 'debo', at: day(1),
  draws: [{ id: 'd1', amount: 100000, at: day(1), due: day(20), account: 'banco' }, { id: 'd2', amount: 50000, at: day(2), due: day(10) }],
  payments: [{ id: 'p1', amount: 60000, at: day(5), account: 'banco' }],
};
check(remaining(borrowed) === 90000 && overpaid(borrowed) === 0, 'préstamo: queda lo entregado menos lo pagado');
const left = drawsLeft(borrowed);
check(left[0]!.draw.id === 'd2' && left[0]!.left === 0 && left[1]!.left === 90000, 'el pago va primero a la entrega que vence antes');
check(nextDue(borrowed) === day(20), 'próxima fecha de pago');
check(balance('banco', [...base, borrowed]) === 108100 + 100000 - 60000, 'lo que te prestan entra a la cuenta y lo que pagas sale');
const lent: Loan = { id: 'l2', type: 'prestamo', person: 'Luis', direction: 'me-deben', at: day(3), draws: [{ id: 'x', amount: 30000, at: day(3), account: 'efectivo' }], payments: [] };
check(balance('efectivo', [...base, lent]) === -10000 + 0 || balance('efectivo', [...base, lent]) === 20000 - 30000, 'lo que prestas sale de la cuenta');
check(remaining({ ...lent, closed: 'perdonado' }) === 0 && remaining({ ...lent, payments: [{ id: 'q', amount: 50000, at: day(4) }] }) === 0 && overpaid({ ...lent, payments: [{ id: 'q', amount: 50000, at: day(4) }] }) === 20000, 'perdonar cierra; pagar de más se detecta');

// Patrimonio.
const records: MoneyRecord[] = [...base, lent, borrowed, { id: 'pc', type: 'activo', name: 'Notebook', value: 400000, emoji: '💻' }];
const worth = netWorth(records);
check(worth.assets === 400000 && worth.owedToMe === 30000 && worth.iOwe === 90000 + 40000, `patrimonio ${JSON.stringify(worth)}`);
check(worth.total === worth.accounts + 400000 + 30000 - 130000, 'total = cuentas + activos + lo que te deben − lo que debes');
done();
