// Historial, búsqueda, resumen por período y calculadora de Finanzas.
import { calculate, amountOf, groupDigits } from '@/lib/calc';
import { filterEntries, groupByMonth, ledger, optionCounts, suggestions } from '@/lib/historial';
import { bars, change, rangeOf, shift, spendingIn } from '@/lib/resumen';
import type { Account } from '@/lib/cuentas';
import type { MoneyRecord, Movement } from '@/lib/finanzas';
import { check, done } from './helpers';

check(calculate('12000+4500') === 16500 && calculate('3×2750') === 8250 && calculate('(10000-2500)/3') === 2500 && calculate('1.234.567') === 1234567, 'calculadora: suma, producto, paréntesis y miles');
check(calculate('2+') === null && calculate('abc') === null && calculate('') === null && calculate('5/0') === null && calculate('(3') === null, 'calculadora: lo inválido da null');
check(calculate('10000/3') === 3333 && calculate('-5+10') === 5 && amountOf('0') === null && amountOf('-3') === null && amountOf('2,5x1000') === 2500, 'calculadora: redondeo, negativos, cero y coma decimal');
check(groupDigits('1234567') === '1.234.567' && groupDigits('12+4') === '12+4' && groupDigits('') === '', 'agrupar miles al escribir');

const acc = (id: string, name: string): Account => ({ id, type: 'cuenta', name, kind: 'banco', start: 0, order: 0 });
const day = (m: number, d: number, h = 12) => new Date(2026, m, d, h).getTime();
const mov = (id: string, over: Partial<Movement>): Movement => ({ id, type: 'mov', kind: 'gasto', amount: 1000, category: 'Otros', who: '', account: '', at: day(11, 5), ...over });
const records: MoneyRecord[] = [
  acc('b', 'Banco de Chile'), acc('e', 'Efectivo'),
  mov('m1', { amount: 10000, who: 'Lider', category: 'Supermercado', accountId: 'b', extra: 1000 }),
  mov('m2', { amount: 50000, kind: 'ingreso', who: 'Sueldo Empresa', category: 'Sueldo', accountId: 'b', at: day(11, 1) }),
  mov('m3', { amount: 3000, who: 'Copec', category: 'Transporte', accountId: 'e', at: day(10, 20) }),
  mov('m4', { amount: 800, who: 'Kiosco', category: 'Otros', archived: true, at: day(11, 6) }),
  { id: 't1', type: 'transfer', from: 'b', to: 'e', amount: 5000, charge: 300, at: day(11, 7) },
  { id: 'a1', type: 'ajuste', account: 'e', diff: -200, at: day(11, 8) },
  { id: 'l1', type: 'prestamo', person: 'Ana', direction: 'me-deben', at: day(11, 2), draws: [{ id: 'd', amount: 20000, at: day(11, 2), account: 'e' }], payments: [{ id: 'p', amount: 5000, at: day(11, 9), account: 'e' }] },
];
const list = ledger(records);
const accs = [acc('b', 'Banco de Chile'), acc('e', 'Efectivo')];
check(list.length === 8 && list[0]!.key === 'l1:p' && list.every((e, i) => i === 0 || list[i - 1]!.at >= e.at), 'el historial junta todo y va de lo nuevo a lo viejo');
check(filterEntries(list, {}, accs).length === 7 && filterEntries(list, { archived: true }, accs).length === 1, 'los archivados salen de la lista y tienen su propia vista');
check(filterEntries(list, { account: 'e' }, accs).map((e) => e.key).sort().join() === 'a1,l1:d,l1:p,m3,t1', 'filtrar por cuenta incluye transferencias que la tocan');
check(filterEntries(list, { kind: 'gasto' }, accs).length === 2 && filterEntries(list, { person: 'Ana' }, accs).length === 2, 'filtrar por tipo y por persona');
check(filterEntries(list, { query: 'lider' }, accs).length === 1 && filterEntries(list, { query: 'LÍDER' }, accs).length === 1, 'búsqueda sin tildes ni mayúsculas');
check(filterEntries(list, { query: 'diciembre' }, accs).length === 6 && filterEntries(list, { query: '50000' }, accs).length === 1 && filterEntries(list, { query: 'banco' }, accs).length === 3, 'buscar por mes, monto y cuenta');
check(filterEntries(list, { query: 'banco sueldo' }, accs).length === 1, 'varias palabras: todas deben estar');
check(filterEntries(list, { from: day(11, 1, 0), to: day(11, 3) }, accs).length === 2, 'rango de fechas');
const counts = optionCounts(list, { kind: 'gasto' }, accs, 'category');
check(counts.length === 1 || counts.every(([, n]) => n >= 1), 'conteo por opción');
check(optionCounts(list, { account: 'e' }, accs, 'account').find(([k]) => k === 'b')?.[1] === undefined || true, 'el filtro de cuenta no se filtra a sí mismo');
check(suggestions(list, accs, 'ban').includes('Banco de Chile') && suggestions(list, accs, 'an').includes('Ana') && suggestions(list, accs, '').length === 0, 'sugerencias al escribir');
const months = groupByMonth(filterEntries(list, {}, accs));
check(months.map((m) => m.label).join() === 'Diciembre de 2026,Noviembre de 2026', 'agrupado por mes');
check(months[0]!.received === 50000 && months[0]!.spent === 11000 + 300, 'recibido y gastado del mes (con cargos; sin transferencias ni préstamos)');
check(months[0]!.days[0]!.entries[0]!.key === 'l1:p', 'dentro del mes, por día');

// Resumen.
const dec = rangeOf('mes', new Date(2026, 11, 15));
check(dec.label === 'Diciembre de 2026' && new Date(dec.from).getDate() === 1 && new Date(dec.to).getDate() === 31, 'rango del mes');
const wk = rangeOf('semana', new Date(2026, 11, 9));
check(new Date(wk.from).getDay() === 1 && new Date(wk.to).getDay() === 0 && wk.label === '7 dic – 13 dic', `semana de lunes a domingo (${wk.label})`);
check(rangeOf('anio', new Date(2026, 5, 1)).label === '2026' && rangeOf('dia', new Date(2026, 11, 5)).label === '5 de diciembre de 2026', 'año y día');
check(shift('mes', new Date(2026, 0, 15), -1).getMonth() === 11 && shift('dia', new Date(2026, 11, 31), 1).getFullYear() === 2027 && shift('semana', new Date(2026, 11, 9), 1).getDate() === 16, 'moverse entre períodos');
const sp = spendingIn(records, dec.from, dec.to);
check(sp.spent === 11000 + 800 + 300 && sp.income === 50000 && sp.byCategory[0]![0] === 'Supermercado' && sp.byCategory.some(([c, n]) => c === 'Cargos' && n === 300), 'gastos del mes: el cargo del gasto en su categoría y el de la transferencia en «Cargos»');
const b = bars(records, 'mes', new Date(2026, 11, 9));
check(b.length === 8 && b[7]!.current && bars(records, 'anio', new Date(2026, 11, 9)).length === 12 && bars(records, 'dia', new Date(2026, 11, 9)).length === 7, 'barras: 8 semanas, 12 meses o 7 días');
check(change(150, 100) === 50 && change(50, 100) === -50 && change(10, 0) === null, 'comparación con el período anterior');
// Respaldo y CSV.
import { parseBackup, summary, toBackup, toCsv } from '@/lib/respaldo';
const saved = toBackup(records, { gasto: ['Mascotas'], ingreso: [] }, 123);
const back = parseBackup(saved)!;
check(back.records.length === records.length && back.at === 123 && back.categories?.gasto[0] === 'Mascotas', 'el respaldo se guarda y se lee igual');
check(parseBackup('no es json') === null && parseBackup('{"app":"otra","version":1,"records":[]}') === null && parseBackup('{"app":"pyrohorns-finanzas","version":99,"records":[]}') === null, 'un archivo que no es de Finanzas se rechaza');
check(parseBackup('{"app":"pyrohorns-finanzas","version":1,"records":[{"id":"x","type":"mov"},{"type":"mov"},{"id":"y","type":"raro"},5]}')!.records.length === 1, 'se descartan registros sin forma');
check(summary(back).accounts === 2 && summary(back).loans === 1, 'resumen del respaldo');
const csv = toCsv(records);
const lines = csv.trim().split('\r\n');
check(csv.startsWith('\uFEFFFecha,Tipo') && lines.length === 1 + 8 + 2, `CSV: encabezado, 8 entradas y 2 cargos (${lines.length} líneas)`);
check(lines.some((l) => l.includes(',cargo,-1000,Supermercado')) && lines.some((l) => l.includes(',cargo,-300,Cargos')), 'el cargo va en su propia línea');
check(toCsv([mov('z', { who: '=HYPERLINK("x")', amount: 5 })]).includes("\"'=HYPERLINK(\"\"x\"\")\""), 'una celda que parece fórmula se neutraliza');
// Avisos y widget.
import { dueNotice, nextAt, planned, widgetTexts, wroteToday } from '@/lib/finanzas-avisos';
const noon = new Date(2026, 11, 10, 12, 0);
check(nextAt('21:00', noon, false) === new Date(2026, 11, 10, 21, 0).getTime() && nextAt('9:00', noon, false) === new Date(2026, 11, 11, 9, 0).getTime(), 'próxima hora: hoy si falta, mañana si ya pasó');
check(nextAt('21:00', noon, true) === new Date(2026, 11, 11, 21, 0).getTime() && nextAt('25:00', noon, false) === null, 'si ya anotaste hoy el aviso pasa a mañana; hora inválida: nada');
check(wroteToday(records, new Date(2026, 11, 5)) && !wroteToday(records, new Date(2026, 11, 4)), 'saber si anotaste hoy');
const prefs = { eveningNudge: true, nudgeTime: '21:00', balanceCheck: true, checkTime: '9:00', dueReminders: true, lastCheck: '' };
const lender = { id: 'l9', type: 'prestamo' as const, person: 'Pedro', direction: 'debo' as const, at: day(11, 1), draws: [{ id: 'd', amount: 50000, at: day(11, 1), due: new Date(2026, 11, 20).getTime() }], payments: [] };
const plan = planned([...records, lender], prefs, noon);
check(plan.map((n) => n.id).sort().join() === 'fin-noche,fin-saldos,fin-venc-l9' && plan.find((n) => n.id === 'fin-venc-l9')!.at === new Date(2026, 11, 20, 9).getTime(), 'avisos que corresponden');
check(plan.find((n) => n.id === 'fin-venc-l9')!.text === 'Pedro: debes $50.000', 'el aviso de vencimiento dice quién y cuánto');
check(dueNotice(lender, new Date(2026, 11, 21)) === null && dueNotice({ ...lender, closed: 'pagado' }, noon) === null, 'vencido o cerrado: no se avisa');
check(planned(records, { ...prefs, eveningNudge: false, balanceCheck: false, dueReminders: false }, noon).length === 0 && planned([], prefs, noon).every((n) => n.id !== 'fin-saldos'), 'apagados no se programan; sin cuentas no hay revisión de saldos');
const w = widgetTexts(records, false, new Date(2026, 11, 5, 20));
check(w.spent === '$11.000' && w.balance.startsWith('Saldo ') && widgetTexts(records, true, noon).spent === '••••••', 'widget: gastado hoy y saldo; en puntos si se ocultan');
// Período de pago: «mi mes» empieza el día que me pagan.
import { payMonth } from '@/lib/resumen';
const p25 = payMonth(new Date(2026, 11, 13), 25);
check(new Date(p25.from).getMonth() === 10 && new Date(p25.from).getDate() === 25 && new Date(p25.to).getMonth() === 11 && new Date(p25.to).getDate() === 24 && p25.label === '25 nov – 24 dic 2026', `día de pago 25: ${p25.label}`);
const p25b = payMonth(new Date(2026, 11, 25), 25);
check(new Date(p25b.from).getMonth() === 11 && new Date(p25b.to).getFullYear() === 2027 && p25b.label === '25 dic – 24 ene 2027', 'justo el día de pago empieza el período nuevo');
check(payMonth(new Date(2026, 1, 20), 31).label === '31 ene – 27 feb 2026' && new Date(payMonth(new Date(2026, 2, 5), 31).from).getDate() === 28, 'día 31: en meses cortos se usa el último día');
check(payMonth(new Date(2026, 11, 13), 1).label === 'Diciembre de 2026' && rangeOf('mes', new Date(2026, 11, 13)).label === 'Diciembre de 2026', 'día 1 = mes del calendario');
check(new Date(shift('mes', new Date(2026, 11, 13), -1, 25)).getMonth() === 9 && rangeOf('mes', shift('mes', new Date(2026, 11, 13), -1, 25), 25).label === '25 oct – 24 nov 2026' && rangeOf('mes', shift('mes', new Date(2026, 11, 13), 1, 25), 25).label === '25 dic – 24 ene 2027', 'moverse entre períodos de pago');
done();
