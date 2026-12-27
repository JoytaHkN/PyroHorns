import { advicePrompt, alerts, cardsIn, categorize, emailText, isMovementNotice, isRepeat, parseBankMail, pesos, summarize, type MoneyRecord, type Movement } from '@/lib/finanzas';
import { check, done } from './helpers';

const buy = parseBankMail('Banco de Chile\nTe informamos que se ha realizado una compra por $12.990 con tu Tarjeta de Crédito ****1234 en LIDER EXPRESS el 05/12/2026 18:22.')!;
check(buy.kind === 'gasto' && buy.amount === 12990 && buy.who === 'LIDER EXPRESS' && buy.account === 'Banco de Chile' && new Date(buy.at!).getDate() === 5, `compra con tarjeta ${JSON.stringify(buy)}`);
const got = parseBankMail('<html><style>p{}</style><p>BancoEstado</p><p>Has recibido una transferencia</p><p>Saldo disponible: $900.000</p><p>Monto: $ 50.000</p><p>Remitente: Juan P&eacute;rez</p></html>')!;
check(got.kind === 'ingreso' && got.amount === 50000 && got.who === 'Juan Pérez' && got.account === 'BancoEstado', `transferencia recibida en HTML ${JSON.stringify(got)}`);
check(parseBankMail('Hola, ¿nos juntamos mañana?') === null, 'sin monto no es movimiento');
check(emailText('Content-Transfer-Encoding: quoted-printable\n\nTransacci=C3=B3n por =\n$1.000').includes('Transacción por $1.000'), 'quoted-printable');
check(categorize('COPEC RUTA 5', 'gasto') === 'Transporte' && categorize('Netflix.com', 'gasto') === 'Suscripciones' && categorize('xyz', 'gasto') === 'Otros', 'categorías por comercio');
const mov = (over: Partial<Movement>): Movement => ({ id: String(Math.random()), type: 'mov', kind: 'gasto', amount: 1000, category: 'Otros', who: '', account: '', at: new Date(2026, 11, 5).getTime(), ...over });
check(categorize('xyz', 'gasto', [mov({ who: 'XYZ', category: 'Salud' })]) === 'Salud', 'recuerda lo que elegiste');
const records: MoneyRecord[] = [
  mov({ amount: 90000, category: 'Compras', who: 'Paris' }),
  mov({ amount: 90000, category: 'Compras', who: 'Paris' }),
  mov({ kind: 'ingreso', amount: 100000, category: 'Sueldo' }),
  mov({ amount: 20000, category: 'Compras', at: new Date(2026, 10, 5).getTime() }),
  { id: 'p', type: 'presupuesto', category: 'Compras', amount: 100000 },
];
const now = new Date(2026, 11, 10);
const s = summarize(records.filter((r): r is Movement => r.type === 'mov'), now);
check(s.spent === 180000 && s.income === 100000 && s.byCategory[0]![0] === 'Compras', 'resumen del mes');
const warned = alerts(records, now).join('\n');
check(warned.includes('pasaste el presupuesto') && warned.includes('más de lo que entró') && warned.includes('más que todo el período anterior') && warned.includes('cobro doble'), `avisos ${warned}`);
check(pesos(1234567) === '$1.234.567' && pesos(-500) === '−$500', 'formato en pesos');
check(advicePrompt(records, now, 'diciembre').includes('Compras: $180.000') && !advicePrompt(records, now, 'diciembre').includes('Paris'), 'al modelo van totales, no comercios');
// El formato real del Banco de Chile (con datos inventados) y su notificación recortada.
const real = 'Compra con Tarjeta de Crédito\nBanco de Chile\n\nAna Pérez:\n\nTe informamos que se ha realizado una compra por $4.321 con Tarjeta de Crédito ****1234 en MINIMARKET CENTRAL el 03/02/2026 10:15.\nRevisa Saldos y Movimientos en App Mi Banco o Banco en Línea.\n\nMás información 600 637 3737.\nSigue estos consejos para evitar fraudes';
const chile = parseBankMail(real)!;
check(chile.amount === 4321 && chile.who === 'MINIMARKET CENTRAL' && chile.account === 'Banco de Chile' && new Date(chile.at!).getMinutes() === 15 && isMovementNotice(real), `Banco de Chile ${JSON.stringify(chile)}`);
const cut = parseBankMail('Banco de Chile\nCompra con Tarjeta de Crédito\nAna Pérez: Te informamos que se ha realizado una compra por $4.321 con Tarje')!;
check(cut.amount === 4321 && cut.account === 'Banco de Chile', 'aviso recortado');
check(!isMovementNotice('Santander: participa por $100.000 pagando con tu tarjeta') && !isMovementNotice('Banco: tu clave vence'), 'las promociones no entran solas');
const first = mov({ amount: 4321, who: 'MINIMARKET CENTRAL', at: chile.at! });
check(isRepeat([first], { amount: 4321, kind: 'gasto', who: '', at: chile.at! + 600_000 }) && isRepeat([first], { amount: 4321, kind: 'gasto', who: 'MINIMARKET', at: chile.at! }), 'no se anota dos veces');
check(!isRepeat([first], { amount: 4321, kind: 'gasto', who: 'COPEC', at: chile.at! }) && !isRepeat([first], { amount: 4321, kind: 'gasto', who: 'MINIMARKET CENTRAL', at: chile.at! + 3_600_000 }), 'otra compra sí');

// Los 4 últimos dígitos de la tarjeta o de la cuenta que trae el aviso (para descontar la compra de la cuenta correcta). Cifras inventadas.
check(buy.cards.join() === '1234' && chile.cards.join() === '1234', `Banco de Chile: «Tarjeta de Crédito ****1234» → ${buy.cards} y ${chile.cards}`);
check(cut.cards.length === 0, 'la notificación recortada antes de los dígitos no trae ninguno');
check(got.cards.length === 0, 'una transferencia recibida no trae ninguno');
// Los dos avisos reales del Banco de Chile (compra con tarjeta de crédito y «Cargo en Cuenta»), con datos inventados.
const credit = parseBankMail('Compra con Tarjeta de Crédito\nBanco de Chile\n\nAna Pérez:\n\nTe informamos que se ha realizado una compra por $46.489 con Tarjeta de\nCrédito ****4321 en SUPER CENTRO OSORNO el 26/12/2026 14:44.\nRevisa Saldos y Movimientos en App Mi Banco o Banco en Línea.\n\nMás información 600 637 3737.\nSigue estos consejos para evitar fraudes')!;
check(credit.kind === 'gasto' && credit.amount === 46489 && credit.who === 'SUPER CENTRO OSORNO' && credit.cards.join() === '4321' && credit.account === 'Banco de Chile', `compra con tarjeta de crédito: ${JSON.stringify(credit)}`);
const debit = parseBankMail('Cargo en Cuenta\nBanco de Chile\n\nAna Pérez:\n\nTe informamos que se ha realizado una compra por $2.000 con cargo a\nCuenta ****8765 en MERPAGO*KIOSCO el 26/12/2026 19:58.\nRevisa Saldos y Movimientos en App Mi Banco o Banco en Línea.\n\nMás información 600 637 3737.')!;
check(debit.kind === 'gasto' && debit.amount === 2000 && debit.who === 'MERPAGO*KIOSCO' && debit.cards.join() === '8765', `compra con cargo a la cuenta: ${JSON.stringify(debit)}`);
const cardsOfText = (t: string) => parseBankMail(`Banco de Chile ${t}`)!.cards.join();
check(cardsOfText('compra por $10.000 con tu tarjeta de crédito terminada en 5678 en COPEC') === '5678', 'terminada en 5678');
check(cardsOfText('compra por $10.000 con tu Tarjeta de Débito N° ************4321') === '4321', 'número enmascarado largo');
check(cardsOfText('compra por $10.000 con Tarjeta de crédito Visa **** 9876') === '9876' && cardsOfText('compra por $10.000 con tarjeta xxxx-2222') === '2222', 'con espacio o guion tras la máscara');
check(cardsOfText('compra por $10.000 con tarjeta •••• 1357') === '1357' && cardsOfText('compra por $10.000 con tarjeta • • • • 2468') === '2468', 'puntos de máscara, juntos o separados');
check(cardsOfText('compra por $10.000. Tarjeta de crédito\n**** 1234') === '1234', 'la máscara en la línea de abajo');
check(cardsOfText('compra por $10.000 con tarjeta, últimos 4 dígitos: 4444') === '4444' && cardsOfText('compra por $10.000 con tarjeta con terminación 5555') === '5555', 'últimos 4 dígitos y terminación');
check(cardsOfText('compra por $10.000 con tarjeta de crédito en LIDER el 05/12/2026 18:22') === '', 'una fecha o un año no son una tarjeta');
check(cardsOfText('compra por $10.000 con tarjeta de crédito. Folio #1234. N° de operación 5678') === '', 'un folio o un número de operación no son una tarjeta');
check(cardsOfText('compra por $10.000 en la cuenta terminada en 7777') === '7777' && cardsOfText('compra por $10.000, cuenta corriente 12345678') === '', 'una cuenta vale si va enmascarada o «terminada en»; el número entero no');
check(cardsOfText('pago de tu Tarjeta de Crédito ****1234 desde tu Cuenta ****5678 por $10.000') === '5678', 'en el pago de la tarjeta solo vale la cuenta de donde sale: el cupo no baja por pagar');
check(cardsOfText('compra por $10.000 con tarjeta de crédito ****1234 en MERCADO PAGO') === '1234', 'un comercio llamado «pago» no hace de la compra un pago de tarjeta');
check(cardsOfText('has recibido una transferencia por $10.000 de Juan (cuenta ****1111) en tu cuenta ****2222') === '1111,2222', 'una transferencia nombra dos cuentas, en el orden en que salen');
check(cardsOfText('compra por $10.000 con tarjeta ****1234 y de nuevo la tarjeta ****1234') === '1234', 'sin repetir');
check(cardsIn('<p>Compra por <b>$4.321</b> con Tarjeta de Cr&eacute;dito ****1234</p>').join() === '1234' && cardsIn('hola').length === 0, 'cardsIn lee el correo tal como llegó (HTML)');

done();
