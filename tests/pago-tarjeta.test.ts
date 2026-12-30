// El aviso del banco de que se pagó la tarjeta de crédito (P106): sube el cupo de la tarjeta, baja la cuenta de origen y no cuenta como gasto.
// El formato es el del Banco de Chile; todas las cifras son inventadas (el repo es público).
import { accountForNotice, balance, netWorth, planCardPayment, type Account, type Transfer } from '@/lib/cuentas';
import { cardsIn, isMovementNotice, parseBankMail, parsePayment, type MoneyRecord } from '@/lib/finanzas';
import { needsModel } from '@/lib/finanzas-modelo';
import { ledger } from '@/lib/historial';
import { pendingMatches, type Bill } from '@/lib/pagos';
import { spendingIn } from '@/lib/resumen';
import { check, done } from './helpers';

const email = `<html><body><h2>Pago de Tarjeta de Crédito Nacional</h2>
<p>Te informamos que se ha efectuado el pago de la tarjeta de crédito nacional en forma exitosa con el siguiente detalle:</p>
<table><tr><td>Origen</td></tr>
<tr><td>Tipo de cuenta</td><td>Cuenta Corriente</td></tr>
<tr><td>N° de cuenta</td><td>00-111-22222-33</td></tr></table>
<table><tr><td>Destino</td></tr>
<tr><td>Tipo de tarjeta</td><td>Tarjeta de Crédito</td></tr>
<tr><td>N° de tarjeta</td><td>*************4321</td></tr>
<tr><td>Utilizado</td><td>$900.000</td></tr></table>
<table><tr><td>Monto</td><td>$25.000</td></tr></table>
<p>viernes 25 de diciembre de 2026</p><p>Banco de Chile</p></body></html>`;

// --- Leer el aviso ---
const pay = parsePayment(email)!;
check(pay && pay.amount === 25000, `el monto es «Monto», no lo «Utilizado»: ${JSON.stringify(pay)}`);
check(pay.card === '4321' && pay.from === '2233', 'tarjeta por su máscara y cuenta de origen por los 4 últimos dígitos de su número entero (con guiones)');
check(pay.account === 'Banco de Chile' && new Date(pay.at!).getDate() === 25 && new Date(pay.at!).getMonth() === 11, 'banco y el día que dice el aviso («viernes 25 de diciembre de 2026»)');
check(isMovementNotice(email) && !needsModel(email), 'es un movimiento y las reglas lo entienden: no se le pasa a un modelo');
check(cardsIn(email).length === 0, 'los dígitos de la tarjeta pagada no sirven para descontar una compra');

const note = parsePayment('Banco de Chile\nPago de Tarjeta de Crédito Nacional\nTe informamos que se ha efectuado el pago de la tarjeta de crédito nacional por $25.000')!;
check(note.amount === 25000 && note.card === '' && note.from === '' && note.account === 'Banco de Chile' && note.at === null, 'notificación recortada: monto y banco, sin dígitos ni fecha');
const masked = parsePayment('Pago de tu Tarjeta de Crédito ****4321 desde tu Cuenta ****2233 por $10.000')!;
check(masked.amount === 10000 && masked.card === '4321' && masked.from === '2233', 'cuenta enmascarada: «desde tu Cuenta ****2233»');
const wrapped = parsePayment('Se ha efectuado el pago de la tarjeta de crédito. N° de cuenta 00-111-22222-\n33. Monto: $ 7.500,00')!;
check(wrapped.from === '2233' && wrapped.amount === 7500, 'el número de cuenta cortado en dos líneas y un monto con decimales');
check(parsePayment('pago de la tarjeta de crédito. Utilizado $900.000') === null, 'solo «Utilizado»: no hay monto del pago');
check(parsePayment('Se ha efectuado el pago de la tarjeta de crédito\nMonto\n$12.000')?.amount === 12000, '«Monto» con el peso en la línea de abajo');

// Lo que no es un pago de la tarjeta sigue siendo una compra.
check(parsePayment('Te informamos que se ha realizado una compra por $12.990 con tu Tarjeta de Crédito ****1234 en LIDER EXPRESS el 05/12/2026 18:22.') === null, 'una compra con la tarjeta');
check(parsePayment('Pago con Tarjeta de Crédito ****1234 en COPEC por $10.000') === null, '«pago con tarjeta» es una compra');
check(parsePayment('Pago de servicios con cargo a tarjeta de crédito ****1234 por $10.000') === null, 'un pago de servicios con la tarjeta es una compra');
check(parsePayment('compra por $10.000 con tarjeta de crédito ****1234 en MERCADO PAGO') === null, 'un comercio llamado «pago»');
check(parseBankMail('Pago con Tarjeta de Crédito ****1234 en COPEC por $10.000')?.cards.join() === '1234', 'y su tarjeta sí se usa para descontarla del cupo');
const withFooter = 'Te informamos que se ha realizado una compra por $12.990 con Tarjeta de Crédito ****1234 en LIDER EXPRESS. Recuerda el pago de tu tarjeta de crédito antes del 5 de enero.';
check(parsePayment(withFooter) === null && parseBankMail(withFooter)?.cards.join() === '1234', 'una compra cuyo pie recuerda «el pago de tu tarjeta» sigue siendo una compra (y baja el cupo)');

// --- Qué hacer con él ---
const T = new Date(2026, 11, 25, 15, 4).getTime();
const acc = (id: string, over: Partial<Account> = {}): Account => ({ id, type: 'cuenta', name: id, kind: 'banco', start: 0, order: 0, ...over });
const corriente = acc('corriente', { name: 'Banco de Chile', start: 500000, cards: ['2233'] });
const tarjeta = acc('tarjeta', { name: 'Tarjeta de ejemplo', kind: 'credito', start: 1000000, order: 1, cards: ['4321'], limit: 1500000 });
const records: MoneyRecord[] = [corriente, tarjeta];

const plan = planCardPayment(records, pay, T, 't1');
check(plan.action === 'add' && plan.transfer.from === 'corriente' && plan.transfer.to === 'tarjeta' && plan.transfer.amount === 25000 && plan.transfer.cardPayment === true && plan.transfer.at === T, 'pago nuevo: de la cuenta a la tarjeta, a la hora de llegada');
const after: MoneyRecord[] = [...records, plan.transfer];
check(balance('tarjeta', after) === 1025000 && balance('corriente', after) === 475000, 'el cupo disponible de la tarjeta sube y la cuenta baja');
check(accountForNotice([corriente, tarjeta], 'Banco de Chile', [], true)?.id === 'tarjeta', 'asigna a la única tarjeta de crédito una compra sin 4 dígitos');
const otraTarjeta = acc('otra-tarjeta', { name: 'Otra tarjeta', kind: 'credito', start: 500000, cards: ['9999'], limit: 500000 });
check(accountForNotice([corriente, tarjeta, otraTarjeta], 'Banco de Chile', [], true) === undefined, 'no adivina la tarjeta si hay más de una y faltan los dígitos');
// Trae dígitos, pero no son de ninguna tarjeta registrada: es otra tarjeta y no se descuenta del cupo de la que ya tiene los suyos.
check(accountForNotice([corriente, tarjeta], 'Banco de Chile', ['5555'], true) === undefined, 'con 4 dígitos desconocidos no se adivina la tarjeta');
check(accountForNotice([corriente, tarjeta], 'Tarjeta de ejemplo', ['5555'], true) === undefined, 'ni aunque el banco se llame como la tarjeta');
const sinDigitos = acc('sin-digitos', { name: 'Tarjeta sin dígitos', kind: 'credito', start: 300000, limit: 300000 });
check(accountForNotice([corriente, sinDigitos], 'Banco de Chile', ['5555'], true)?.id === 'sin-digitos', 'sí vale la única tarjeta de crédito que aún no tiene dígitos anotados');
check(netWorth(after).iOwe === 475000 && netWorth(records).iOwe === 500000, 'lo que debes en la tarjeta baja');
check(spendingIn(after, new Date(2026, 11, 1).getTime(), new Date(2026, 11, 31).getTime()).spent === 0, 'pagar la tarjeta no es un gasto');

// Una compra con tarjeta de crédito sin 4 dígitos debe caer en la única tarjeta de crédito y bajar su cupo disponible.
const withoutDigits = parseBankMail('Compra por $37.500 con tarjeta de crédito en Tienda de ejemplo el 14/11/2026 10:05 Banco de Chile')!;
check(withoutDigits.creditCard && withoutDigits.cards.length === 0, 'detecta compra con tarjeta de crédito aunque el aviso no traiga sus dígitos');
const guessed = accountForNotice([corriente, tarjeta], withoutDigits.account, withoutDigits.cards, withoutDigits.creditCard);
check(guessed?.id === 'tarjeta', 'compra con crédito sin dígitos va a la única tarjeta de crédito');
const spent: MoneyRecord[] = [...records, { id: 'm1', type: 'mov', kind: 'gasto', amount: 37500, category: 'Compras', who: 'Tienda de ejemplo', account: withoutDigits.account, at: T, ...(guessed ? { accountId: guessed.id } : {}) }];
check(balance('tarjeta', spent) === 962500, 'la compra con tarjeta de crédito reduce el cupo disponible de la tarjeta');
check(balance('corriente', spent) === 500000, 'la compra con tarjeta de crédito no toca la cuenta bancaria');

const entry = ledger(after)[0]!;
check(entry.kind === 'transfer' && entry.title === 'Pago de tarjeta' && entry.accountIds.join() === 'corriente,tarjeta', 'en el historial: «Pago de tarjeta» entre las dos cuentas');

// La notificación llega recortada y después el correo completo: es el mismo pago, y el correo completa lo que faltaba.
const first = planCardPayment(records, note, T, 'n1');
check(first.action === 'add' && first.transfer.from === 'corriente' && first.transfer.to === '', 'recortada: la cuenta se supone por el banco y la tarjeta queda sin decir');
const second = planCardPayment([...records, first.transfer], pay, T + 2 * 60_000, 'n2');
check(second.action === 'update' && second.transfer.id === 'n1' && second.transfer.to === 'tarjeta' && second.transfer.from === 'corriente', 'el correo completa la tarjeta del pago ya anotado');
const full: MoneyRecord[] = [...records, second.transfer];
check(planCardPayment(full, pay, T + 3 * 60_000, 'n3').action === 'repeat' && planCardPayment(full, note, T + 60_000, 'n4').action === 'repeat', 'un tercer aviso del mismo pago no se anota otra vez');
check(planCardPayment(full, { ...pay, amount: 30000 }, T, 'n5').action === 'add', 'otro monto es otro pago');
check(planCardPayment(full, pay, T + 2 * 86_400_000, 'n6').action === 'add', 'el mismo monto dos días después es otro pago');
check(planCardPayment(full, { ...pay, card: '9999' }, T, 'n7').action === 'add', 'otra tarjeta (sin registrar) con el mismo monto no se confunde con esta');

// La suposición de la notificación recortada se corrige con los dígitos del correo.
const ahorro = acc('ahorro', { name: 'Cuenta de ahorro', kind: 'ahorro', start: 200000, order: 2, cards: ['7777'] });
const many: MoneyRecord[] = [...records, ahorro];
const guess = planCardPayment(many, note, T, 'g1');
const fix = planCardPayment([...many, guess.transfer], { ...pay, from: '7777' }, T + 60_000, 'g2');
check(guess.transfer.from === 'corriente' && fix.action === 'update' && fix.transfer.from === 'ahorro' && fix.transfer.to === 'tarjeta', 'si el correo dice otra cuenta, se corrige la que se había supuesto');

// Lo anotado a mano.
const manual: Transfer = { id: 'man', type: 'transfer', from: 'corriente', to: 'tarjeta', amount: 25000, at: new Date(2026, 11, 25, 12).getTime() };
check(planCardPayment([...records, manual], pay, T, 'm1').action === 'repeat', 'ya lo habías anotado a mano ese día: no se repite');
check(planCardPayment([...records, { ...manual, to: 'corriente', from: 'tarjeta' }], pay, T, 'm2').action === 'add', 'una transferencia a otra cuenta con el mismo monto no es este pago');

// Cuentas que no están registradas: se anota igual, para completarlo al abrirlo.
const lost = planCardPayment([], pay, T, 'u1');
check(lost.action === 'add' && lost.transfer.from === '' && lost.transfer.to === '' && lost.transfer.cardPayment === true, 'sin cuentas registradas queda anotado con las puntas vacías');
check(ledger([lost.transfer])[0]!.accountIds.length === 0 && balance('corriente', [corriente, lost.transfer]) === 500000, 'las puntas vacías no tocan ningún saldo ni salen en la lista');
const byName = planCardPayment([acc('banco', { name: 'Banco de Chile', start: 100 }), tarjeta], pay, T, 'u2');
check(byName.transfer.from === 'banco' && byName.transfer.to === 'tarjeta', 'sin dígitos registrados en la cuenta, la que se llama como el banco es el origen');
const onlyCards = planCardPayment([acc('visa', { name: 'Banco de Chile Visa', kind: 'credito', start: 100, order: 1 }), tarjeta], { ...pay, from: '' }, T, 'u3');
check(onlyCards.transfer.from === '', 'la plata no sale de otra tarjeta de crédito, aunque se llame como el banco');

// --- «Pagos del mes»: el pago de la tarjeta calza con un pago «Tarjeta de crédito» ---
const bill: Bill = { id: 'b1', type: 'pago-fijo', name: 'Tarjeta de crédito', emoji: '💳', amount: 0, dueDay: 28, category: 'Otros', match: ['pago tarjeta', 'tarjeta de credito'], order: 0, since: '2026-01' };
const found = pendingMatches([bill, ...after], new Date(2026, 11, 26).getTime(), () => undefined, () => 'tk');
check(found.length === 1 && found[0]!.movementId === 't1' && found[0]!.amount === 25000 && found[0]!.period === '2026-12' && found[0]!.status === 'por-validar', 'el pago de la tarjeta queda «por validar» en el pago del mes');
check(pendingMatches([bill, ...records, manual], new Date(2026, 11, 26).getTime(), () => undefined, () => 'tk').length === 0, 'una transferencia hecha a mano no se propone como pago del mes');

done();
