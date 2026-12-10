import { advicePrompt, alerts, categorize, emailText, parseBankMail, pesos, summarize, type MoneyRecord, type Movement } from '@/lib/finanzas';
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
check(warned.includes('pasaste el presupuesto') && warned.includes('más de lo que entró') && warned.includes('más que todo el mes') && warned.includes('cobro doble'), `avisos ${warned}`);
check(pesos(1234567) === '$1.234.567' && pesos(-500) === '−$500', 'formato en pesos');
check(advicePrompt(records, now, 'diciembre').includes('Compras: $180.000') && !advicePrompt(records, now, 'diciembre').includes('Paris'), 'al modelo van totales, no comercios');
done();
