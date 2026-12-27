// Cuentas, transferencias, ajustes, préstamos y patrimonio (la idea de Tally, solo pesos chilenos).
import { accountFor, accountForCard, accountForNotice, accounts, adjustmentFor, balance, cardOwner, cardsLabel, drawsLeft, netWorth, nextDue, overdraws, overpaid, parseCards, relinkToCard, remaining, type Account, type Loan } from '@/lib/cuentas';
import { summarize, summarizeRange, type MoneyRecord, type Movement } from '@/lib/finanzas';
import { spendingIn } from '@/lib/resumen';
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
const summed = summarize(withTransfer, new Date(2026, 11, 1));
check(summed.spent === 30000 + 11900 + 40000 + 5000 + 500 && summed.byCategory.find(([c]) => c === 'Otros')?.[1] === 86900 && summed.byCategory.find(([c]) => c === 'Cargos')?.[1] === 500, 'la transferencia no cuenta como gasto, pero su cargo sí («Cargos»), igual que el cargo de un gasto');
// Un solo cálculo de «Gastado» en toda la app: el de Resumen (antes «Más» y los avisos no contaban el cargo de las transferencias).
check(JSON.stringify(summarizeRange(withTransfer, day(1), day(31))) === JSON.stringify(spendingIn(withTransfer, day(1), day(31))), 'summarizeRange y el Resumen dan la misma cifra');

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
check(balance('efectivo', [...base, lent]) === -10000, 'lo que prestas sale de la cuenta');
check(remaining({ ...lent, closed: 'perdonado' }) === 0 && remaining({ ...lent, payments: [{ id: 'q', amount: 50000, at: day(4) }] }) === 0 && overpaid({ ...lent, payments: [{ id: 'q', amount: 50000, at: day(4) }] }) === 20000, 'perdonar cierra; pagar de más se detecta');

// Patrimonio.
const records: MoneyRecord[] = [...base, lent, borrowed, { id: 'pc', type: 'activo', name: 'Notebook', value: 400000, emoji: '💻' }];
const worth = netWorth(records);
check(worth.assets === 400000 && worth.owedToMe === 30000 && worth.iOwe === 90000 + 40000, `patrimonio ${JSON.stringify(worth)}`);
check(worth.total === worth.accounts + 400000 + 30000 - 130000, 'total = cuentas + activos + lo que te deben − lo que debes');

// Tarjetas y cuentas: los 4 últimos dígitos que traen los avisos llevan cada compra a su cuenta (cifras inventadas).
check(JSON.stringify(parseCards('1234')) === '["1234"]' && JSON.stringify(parseCards('1234, 5678')) === '["1234","5678"]' && JSON.stringify(parseCards('****1234 1234')) === '["1234"]' && JSON.stringify(parseCards('  ')) === '[]', 'parseCards: uno, varios, con máscara o sin nada');
check(parseCards('123') === null && parseCards('12345') === null && parseCards('1234, 56') === null, 'parseCards: cada grupo lleva exactamente 4 cifras');
const withCards: MoneyRecord[] = [
  acc('banco', { name: 'Banco de Chile', start: 500000, cards: ['5678'] }),
  acc('tc', { name: 'Tarjeta de ejemplo', kind: 'credito', start: 1500000, order: 1, cards: ['1234', '4321'] }),
  acc('cmr', { name: 'CMR', kind: 'credito', start: 0, order: 2 }),
  acc('vieja', { name: 'Vieja', kind: 'credito', order: 3, archived: true, cards: ['9999'] }),
];
check(cardOwner(withCards, '1234')?.id === 'tc' && cardOwner(withCards, '4321')?.id === 'tc' && cardOwner(withCards, '0000') === undefined, 'cardOwner: quién tiene la tarjeta');
check(cardOwner(withCards, '1234', 'tc') === undefined && cardOwner(withCards, '9999')?.id === 'vieja', 'cardOwner: sin contar la propia cuenta y contando las archivadas');
check(accountForCard(withCards, ['1234'])?.id === 'tc' && accountForCard(withCards, ['9999']) === undefined && accountForCard(withCards, []) === undefined, 'accountForCard: por los dígitos; una archivada no recibe nada');
check(accountForCard(withCards, ['0000', '4321'])?.id === 'tc' && accountForCard(withCards, ['1234', '5678'])?.id === 'tc', 'accountForCard: con varios números en el aviso vale el primero que esté registrado');
check(accountForNotice(withCards, 'Banco de Chile', ['1234'])?.id === 'tc', 'un aviso del Banco de Chile con la tarjeta 1234 va a la tarjeta, no a la cuenta que se llama como el banco');
check(accountForNotice(withCards, 'Banco de Chile', ['5678'])?.id === 'banco', 'con los dígitos de la cuenta del banco, va a esa cuenta');
check(accountForNotice(withCards, 'Banco de Chile', [])?.id === 'banco', 'sin dígitos (una transferencia) sigue por el nombre del banco');
check(accountForNotice(withCards, 'Banco de Chile', ['0000']) === undefined, 'un número que nadie registró no se descuenta de la cuenta que declaró otros');
check(accountForNotice(withCards, 'Banco de Chile', ['0000', '5678'])?.id === 'banco', 'una transferencia recibida que nombra la cuenta de quien envía y la propia llega a la propia');
check(accountForNotice(withCards, 'CMR', ['0000'])?.id === 'cmr', 'una cuenta sin dígitos registrados recibe por el nombre, como antes');
check(accountForNotice(withCards, '', ['1234'])?.id === 'tc' && accountForNotice(withCards, '', []) === undefined, 'sin banco, los dígitos bastan');
// Lo que se ve en la píldora: la compra con la tarjeta baja el cupo disponible.
const bought = mov({ amount: 12990, accountId: accountForNotice(withCards, 'Banco de Chile', ['1234'])!.id });
check(balance('tc', [...withCards, bought]) === 1500000 - 12990 && balance('banco', [...withCards, bought]) === 500000, 'la compra baja el cupo de la tarjeta y no el saldo de la cuenta');
const abono = mov({ kind: 'ingreso', amount: 100000, accountId: 'tc' });
check(balance('tc', [...withCards, bought, abono]) === 1500000 - 12990 + 100000, 'un pago o abono a la tarjeta sube el cupo disponible');
// La notificación recortada (sin dígitos) y después el correo completo.
const first = mov({ id: 'n1', amount: 4321, who: '', account: 'Banco de Chile' });
const fixed = relinkToCard(first, withCards[1] as Account, withCards, 'Banco de Chile');
check(fixed?.accountId === 'tc' && fixed.id === 'n1' && fixed.amount === 4321, 'relinkToCard: el movimiento sin cuenta queda en la tarjeta');
check(relinkToCard(fixed!, withCards[1] as Account, withCards, 'Banco de Chile') === null, 'relinkToCard: si ya estaba en esa cuenta, no hay nada que cambiar');
check(relinkToCard(mov({ accountId: 'banco' }), withCards[1] as Account, withCards, 'Banco de Chile')?.accountId === 'tc', 'relinkToCard: corrige lo que la app adivinó por el nombre del banco');
check(relinkToCard(mov({ accountId: 'cmr' }), withCards[1] as Account, withCards, 'Banco de Chile') === null, 'relinkToCard: respeta la cuenta que eligió el usuario');
check(cardsLabel(acc('x')) === '' && cardsLabel({ cards: ['1234'] }) === 'Tarjeta terminada en 1234' && cardsLabel({ cards: ['1234', '5678'] }) === 'Tarjetas terminadas en 1234 y 5678' && cardsLabel({ cards: ['1', '2', '3'] }) === 'Tarjetas terminadas en 1, 2 y 3', 'cardsLabel');
check(cardsLabel({ kind: 'banco', cards: ['8765'] }) === 'Terminada en 8765' && cardsLabel({ kind: 'credito', cards: ['8765'] }) === 'Tarjeta terminada en 8765', 'cardsLabel: en una cuenta de banco no dice «tarjeta»');

// Tarjeta de crédito como cupo: su número es lo disponible, no plata tuya; lo que debes es lo usado del cupo.
const cupo: MoneyRecord[] = [
  acc('corriente', { start: 100000 }),
  acc('visa', { kind: 'credito', start: 1500000, order: 1, limit: 2000000 }),
  acc('cmr2', { kind: 'credito', start: 800000, order: 2 }),
  acc('antigua', { kind: 'credito', start: -50000, order: 3 }),
  mov({ accountId: 'visa', amount: 200000 }),
];
const wc = netWorth(cupo);
check(balance('visa', cupo) === 1300000, 'el cupo disponible baja con la compra');
check(wc.accounts === 100000, `el cupo disponible no cuenta como plata tuya: ${wc.accounts}`);
check(wc.iOwe === 2000000 - 1300000 + 50000, `con el cupo total, debes lo usado del cupo; la tarjeta sin cupo total no suma deuda y la antigua suma lo que está bajo cero: ${wc.iOwe}`);
check(wc.total === 100000 - 750000, 'patrimonio = cuentas − lo que debes');

done();
