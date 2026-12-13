// Finanzas alimentada desde Claude o la terminal: JSON y CSV, montos y fechas, sin repetir.
import { dedupe, parseIncoming, toAmount, toTime, CLAUDE_ORDER } from '@/lib/finanzas-import';
import type { Movement } from '@/lib/finanzas';
import { check, done } from './helpers';

check(toAmount('$12.990') === 12990 && toAmount('12990,4') === 12990 && toAmount(5000.4) === 5000 && toAmount('abc') === null && toAmount(-3) === null && toAmount('1.234.567') === 1234567, 'montos en varios formatos');
check(toTime('2026-12-05', '18:22') === new Date(2026, 11, 5, 18, 22).getTime() && toTime('05/12/2026') === new Date(2026, 11, 5, 12, 0).getTime() && toTime('2026-12-05T09:30') === new Date(2026, 11, 5, 9, 30).getTime() && toTime('2026-13-01') === null && toTime('hola') === null, 'fechas con y sin hora');

const json = JSON.stringify([
  { fecha: '2026-12-01', tipo: 'gasto', monto: 47321, comercio: 'Lider', cuenta: 'Banco de Chile' },
  { fecha: '2026-12-02', tipo: 'Transferencia recibida', monto: '$50.000', comercio: 'Juan Pérez' },
  { fecha: '2026-12-03', tipo: 'gasto', monto: 'cero', comercio: 'X' },
  { fecha: 'ayer', tipo: 'gasto', monto: 100 },
  { Fecha: '2026-12-04', Tipo: 'compra', Monto: 7990, Comercio: 'Copec', Categoria: 'Transporte' },
]);
const a = parseIncoming(json);
check(a.items.length === 3 && a.skipped === 2 && a.items[0]!.category === 'Supermercado' && a.items[1]!.kind === 'ingreso' && a.items[2]!.category === 'Transporte' && a.items[0]!.account === 'Banco de Chile', 'JSON: válidos, descartados, categoría por comercio y encabezados con mayúsculas');
check(parseIncoming(JSON.stringify({ movimientos: [{ fecha: '2026-12-01', tipo: 'gasto', monto: 1000, comercio: 'a' }] })).items.length === 1 && parseIncoming('no json {').items.length === 0 && parseIncoming('[]').items.length === 0, 'también {movimientos:[…]}; texto roto: nada');
const csv = 'fecha;tipo;monto;comercio;cuenta\n2026-12-01;gasto;12.990;"Café, Centro";CMR\n2026-12-02;ingreso;50000;Sueldo;\n';
const b = parseIncoming(csv);
check(b.items.length === 2 && b.items[0]!.who === 'Café, Centro' && b.items[0]!.amount === 12990 && b.items[1]!.kind === 'ingreso', 'CSV con punto y coma y comillas');
const existing: Movement[] = [{ id: 'm', type: 'mov', kind: 'gasto', amount: 47321, category: 'x', who: 'LIDER EXPRESS', account: '', at: new Date(2026, 11, 1, 12).getTime() }];
const d = dedupe(a.items, existing);
check(d.fresh.length === 2 && d.repeated === 1, 'lo que ya estaba no se repite');
check(dedupe([a.items[1]!, a.items[1]!], []).fresh.length === 1, 'repetido dentro del mismo archivo');
check(CLAUDE_ORDER.includes('/workspace/finanzas/movimientos.json') && CLAUDE_ORDER.includes('"tipo"'), 'la orden para Claude dice dónde y cómo escribir');
done();
