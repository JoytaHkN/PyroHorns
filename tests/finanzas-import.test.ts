// Finanzas alimentada desde Claude o la terminal: JSON y CSV, montos y fechas, sin repetir.
import { agentCommand, chatOrder, claudeOrder, periodText, dedupe, extractJson, parseIncoming, toAmount, toTime } from '@/lib/finanzas-import';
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
check(claudeOrder('x').includes('/workspace/finanzas/movimientos.json') && claudeOrder('x').includes('"tipo"'), 'la orden para Claude dice dónde y cómo escribir');
const det = parseIncoming(JSON.stringify([{ fecha: '2026-12-07', hora: '19:42', tipo: 'gasto', monto: 24990, comercio: 'Farmacia Cruz Verde', comuna: 'Ñuñoa', detalle: ['Paracetamol', { nombre: 'Jarabe', precio: 5990 }] }]));
check(det.items[0]!.place === 'Ñuñoa' && det.items[0]!.detail === 'Paracetamol; Jarabe 5990' && new Date(det.items[0]!.at).getHours() === 19, 'comuna, hora y detalle de la compra');
check(parseIncoming(JSON.stringify([{ fecha: '2026-12-07', tipo: 'gasto', monto: 37500, comercio: 'Tienda de ejemplo', detalle: 'Compra con tarjeta de crédito' }])).items[0]!.creditCard, 'el JSON identifica crédito por el detalle aunque no traiga los dígitos');
check(chatOrder('x').includes('comuna') && chatOrder('x').includes('detalle') && claudeOrder('x').includes('hora exacta'), 'las órdenes piden local, comuna, hora y detalle');
check(periodText(new Date(2026, 10, 25).getTime(), new Date(2026, 11, 24, 23, 59).getTime()) === 'del 25 de noviembre al 24 de diciembre de 2026' && claudeOrder('del 25 de noviembre al 24 de diciembre de 2026').includes('del 25 de noviembre') && agentCommand('claude', 'del 1 al 5').includes('del 1 al 5'), 'la orden lleva el período elegido');
check(extractJson('Claro:\n```json\n[{"a":1}]\n```\nListo') === '[{"a":1}]' && extractJson('texto [1, 2] fin') === '[1, 2]' && extractJson('nada') === null && extractJson('[roto') === null, 'saca el JSON de la respuesta de un chat');
check(agentCommand('claude').includes("claude -p '") && agentCommand('claude').includes('--allowedTools') && agentCommand('codex').includes('codex exec') && agentCommand('codex').includes('mkdir -p /workspace/finanzas') && !agentCommand('claude').includes('--dangerously'), 'orden de terminal para Claude y Codex, sin saltarse los permisos');

// La tarjeta del movimiento (sus 4 últimos dígitos): se acepta con máscara, sola o con el nombre, y sin ella queda vacía.
const withCard = parseIncoming(JSON.stringify([
  { fecha: '2026-12-01', tipo: 'gasto', monto: 1000, comercio: 'a', tarjeta: '****1234' },
  { fecha: '2026-12-02', tipo: 'gasto', monto: 2000, comercio: 'b', tarjeta: 'Visa 5678' },
  { fecha: '2026-12-03', tipo: 'gasto', monto: 3000, comercio: 'c', Tarjeta: '4321' },
  { fecha: '2026-12-04', tipo: 'gasto', monto: 4000, comercio: 'd', tarjeta: '5412 **** **** 9876' },
  { fecha: '2026-12-05', tipo: 'gasto', monto: 5000, comercio: 'e', tarjeta: 'sin dato' },
  { fecha: '2026-12-06', tipo: 'gasto', monto: 6000, comercio: 'f' },
])).items;
check(withCard.map((i) => i.card).join() === '1234,5678,4321,9876,,', `tarjeta en el JSON: ${withCard.map((i) => i.card).join()}`);
check(parseIncoming('fecha;tipo;monto;comercio;tarjeta\n2026-12-01;gasto;12.990;Lider;****4455\n').items[0]!.card === '4455', 'tarjeta también en el CSV');
check(claudeOrder('x').includes('"tarjeta"') && chatOrder('x').includes('"tarjeta"'), 'las órdenes a Claude y a los chats piden la tarjeta');

done();
