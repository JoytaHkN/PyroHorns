import type { Movement } from '@/lib/finanzas';
import { hasRemoteImages, mailHtml, parseMessage, partText } from '@/lib/mime';
import { parseRoute } from '@/lib/notice-route';
import {
  billNotices,
  billState,
  dueOf,
  mailEvidence,
  matchMovement,
  mentions,
  monthSummary,
  noticeEvidence,
  parseMatch,
  pendingMatches,
  periodOf,
  shiftPeriod,
  suggestMatch,
  tickets,
  unusualAmount,
  type Bill,
  type BillTicket,
} from '@/lib/pagos';
import { parseBackup, toBackup } from '@/lib/respaldo';
import { check, done } from './helpers';

const bill = (over: Partial<Bill>): Bill => ({ id: 'b1', type: 'pago-fijo', name: 'Luz', emoji: '💡', amount: 25000, dueDay: 15, category: 'Cuentas del hogar', match: ['enel'], order: 0, since: '2026-01', ...over });
const mov = (over: Partial<Movement>): Movement => ({ id: 'm1', type: 'mov', kind: 'gasto', amount: 24890, category: 'Cuentas del hogar', who: 'ENEL DISTRIBUCION', account: 'BancoEstado', at: new Date(2027, 0, 10, 12).getTime(), ...over });
const ticket = (over: Partial<BillTicket>): BillTicket => ({ id: 't1', type: 'pago-mes', billId: 'b1', period: '2027-01', status: 'pagada', amount: 25000, at: new Date(2027, 0, 9).getTime(), source: 'manual', ...over });

// Meses y vencimientos
check(periodOf(new Date(2027, 0, 31)) === '2027-01' && shiftPeriod('2027-01', -1) === '2026-12' && shiftPeriod('2026-12', 1) === '2027-01', 'meses: AAAA-MM y cambio de año');
check(new Date(dueOf({ dueDay: 31 }, '2027-02')).getDate() === 28 && new Date(dueOf({ dueDay: 31 }, '2028-02')).getDate() === 29, 'el 31 en febrero vence el último día');

// Estados
const jan = (d: number, h = 12) => new Date(2027, 0, d, h).getTime();
check(billState(bill({}), [], '2027-01', jan(5)).state === 'pendiente', 'antes: pendiente');
check(billState(bill({}), [], '2027-01', jan(13)).state === 'vence-pronto', 'a 3 días: vence pronto');
check(billState(bill({}), [], '2027-01', jan(15, 22)).state === 'vence-pronto', 'el mismo día aún no está vencida');
check(billState(bill({}), [], '2027-01', jan(16)).state === 'vencida', 'al día siguiente: vencida');
check(billState(bill({}), [ticket({})], '2027-01', jan(16)).state === 'pagada', 'con ticket pagado: pagada');
check(billState(bill({}), [ticket({ status: 'por-validar' })], '2027-01', jan(16)).state === 'por-validar', 'por validar');
check(billState(bill({}), [ticket({ status: 'descartada' })], '2027-01', jan(16)).state === 'vencida', 'lo descartado no cuenta');
check(billState(bill({}), [ticket({ status: 'por-validar', id: 'a' }), ticket({ id: 'b' })], '2027-01', jan(16)).ticket?.id === 'b', 'manda el pagado sobre el por validar');

// Resumen del mes
const water = bill({ id: 'b2', name: 'Agua', amount: 0, dueDay: 20, match: ['aguas andinas'] });
const rent = bill({ id: 'b3', name: 'Arriendo', amount: 400000, dueDay: 5, match: [] });
const future = bill({ id: 'b4', name: 'Gimnasio', since: '2027-02' });
const sum = monthSummary([bill({}), water, rent, future, ticket({ amount: 24890 })], '2027-01', jan(10));
check(sum.total === 3 && sum.paid === 1 && sum.overdue === 1, `resumen: 3 pagos (el de febrero no), 1 pagado, 1 vencido (${JSON.stringify(sum)})`);
check(sum.paidAmount === 24890 && sum.missingAmount === 400000 && sum.missingVariable === 1, 'resumen: pagado, falta y variables');

const gone = bill({ id: 'b7', name: 'Cable', archived: true });
check(monthSummary([gone], '2027-01', jan(10)).total === 0 && monthSummary([gone, ticket({ billId: 'b7', id: 'tg' })], '2027-01', jan(10)).total === 1, 'archivado: solo en los meses donde se marcó');

// Palabras
check(mentions({ match: ['gas'] }, 'Compra en GASOLINERA') === false && mentions({ match: ['gas'] }, 'Pago GAS natural') === true, '«gas» no calza con «gasolinera»');
check(mentions({ match: ['aguas andinas'] }, 'PAGO AGUAS ANDINAS S.A.') && mentions({ match: ['compañía'] }, 'COMPANIA X'), 'varias palabras y tildes');
check(suggestMatch('Luz').includes('enel') && suggestMatch('Agua potable').includes('aguas andinas') && suggestMatch('Club de tenis')[0] === 'club de tenis', 'sugerencias por nombre');
check(JSON.stringify(parseMatch('Enel,  CGE ; ab\nenel')) === '["enel","cge"]', 'palabras: minúsculas, sin repetir, mínimo 3 letras');

// Coincidencias
const records = [bill({}), water, rent];
check(matchMovement(records, mov({}))?.bill.id === 'b1', 'el gasto de ENEL calza con Luz');
check(matchMovement(records, mov({ who: 'Transferencia' }), 'Pago de cuenta Aguas Andinas')?.bill.id === 'b2', 'calza por el texto del aviso');
check(matchMovement(records, mov({ kind: 'ingreso' })) === null, 'un ingreso nunca');
check(matchMovement([...records, ticket({ status: 'por-validar', movementId: 'm1' })], mov({})) === null, 'un gasto ya ligado no se vuelve a usar');
check(matchMovement([...records, ticket({ status: 'descartada', movementId: 'm1' })], mov({})) === null, 'descartado para ese pago: no se propone otra vez');
const late = mov({ id: 'm2', at: new Date(2027, 0, 30).getTime() });
check(matchMovement([...records, ticket({})], late)?.period === '2027-02', 'enero ya pagado y paga a fin de mes: es el de febrero');
check(matchMovement([...records, ticket({})], mov({ id: 'm3', at: jan(20) })) === null, 'enero pagado y febrero lejos: no calza');
const two = [bill({}), bill({ id: 'b9', name: 'Luz oficina', amount: 60000 })];
check(matchMovement(two, mov({ amount: 59000 }))?.bill.id === 'b9', 'con dos que calzan, gana el monto más parecido');
check(unusualAmount(bill({}), 40000) && !unusualAmount(bill({}), 26000) && !unusualAmount(water, 99999), 'monto distinto de lo habitual');

// Tickets por validar
let n = 0;
const ev = { evidence: noticeEvidence('cl.bancoestado.app\nPago a ENEL por $24.890', jan(10)), text: 'Pago a ENEL por $24.890' };
const found = pendingMatches([...records, mov({}), mov({ id: 'm5', at: jan(10) + 60_000 })], jan(11), (id) => (id === 'm1' ? ev : undefined), () => `n${++n}`);
check(found.length === 1 && found[0]!.status === 'por-validar' && found[0]!.movementId === 'm1' && found[0]!.source === 'notificacion', 'dos avisos del mismo pago: un solo ticket, con su evidencia');
check(found[0]!.evidence?.app === 'cl.bancoestado.app' && found[0]!.evidence.text === 'Pago a ENEL por $24.890', 'notificación: app y texto');
check(pendingMatches([mov({})], jan(11), () => undefined, () => 'x').length === 0, 'sin pagos fijos no hace nada');
const old = pendingMatches([...records, mov({ at: new Date(2026, 10, 10).getTime() })], jan(11), () => undefined, () => 'x');
check(old.length === 0, 'gastos de hace dos meses no se revisan');
const hist = pendingMatches([...records, mov({})], jan(11), () => undefined, () => 'h');
check(hist[0]?.source === 'historial' && !hist[0]?.evidence, 'sin evidencia: viene del historial');

// Avisos de vencimiento
const notes = billNotices([bill({}), water, ticket({ billId: 'b2', id: 'tw' })], new Date(2027, 0, 5, 10));
const luz = notes.find((x) => x.id === 'fin-pago-b1-2027-01');
check(!!luz && new Date(luz.at).getDate() === 13 && new Date(luz.at).getHours() === 9, 'aviso dos días antes, a las 9');
check(!notes.some((x) => x.id.startsWith('fin-pago-b2-2027-01')), 'lo pagado no avisa');
check(notes.some((x) => x.id === 'fin-pago-b1-2027-02'), 'también el del mes siguiente');
const sameDay = billNotices([bill({})], new Date(2027, 0, 14, 8));
check(new Date(sameDay.find((x) => x.id.endsWith('2027-01'))!.at).getDate() === 15, 'pasada la hora del aviso previo: el mismo día del vencimiento');
check(parseRoute('/finanzas?tab=pagos')?.screen === 'finanzas' && parseRoute('/finanzas?tab=otra') === null, 'el aviso abre Pagos; otra pestaña no se acepta');

// Respaldo
const back = parseBackup(toBackup([bill({}), ticket({})], undefined, 1));
check(back?.records.length === 2 && tickets(back.records).length === 1, 'los pagos van en el respaldo');

// Correos (MIME)
const pdf = btoa('%PDF-1.4 boleta');
const raw = [
  'From: =?UTF-8?B?RW5lbCBDaGlsZQ==?= <boletas@enel.cl>',
  'Subject: =?ISO-8859-1?Q?Tu_boleta_est=E1_lista?=',
  'Date: Sun, 10 Jan 2027 12:30:00 -0300',
  'Message-ID: <abc123@enel.cl>',
  'Content-Type: multipart/mixed; boundary="XX"',
  '',
  '--XX',
  'Content-Type: multipart/alternative; boundary="YY"',
  '',
  '--YY',
  'Content-Type: text/plain; charset=utf-8',
  'Content-Transfer-Encoding: base64',
  '',
  btoa(unescape(encodeURIComponent('Monto: $24.890 · vence el 15'))),
  '--YY',
  'Content-Type: text/html; charset=utf-8',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  '<p>Monto <b>$24.890</b></p><img src=3D"cid:logo1"><img src=3D"https://track.example/p.gif"><script>alert(1)</script>',
  '--YY--',
  '--XX',
  'Content-Type: image/png',
  'Content-ID: <logo1>',
  'Content-Transfer-Encoding: base64',
  '',
  btoa('PNGDATA'),
  '--XX',
  'Content-Type: application/pdf; name="boleta.pdf"',
  'Content-Disposition: attachment; filename="boleta.pdf"',
  'Content-Transfer-Encoding: base64',
  '',
  pdf,
  '--XX--',
  '',
].join('\r\n');
const mail = parseMessage(raw);
check(mail.from === 'Enel Chile <boletas@enel.cl>' && mail.subject === 'Tu boleta está lista', `cabeceras codificadas (${mail.from} | ${mail.subject})`);
check(mail.messageId === 'abc123@enel.cl' && new Date(mail.date).getUTCHours() === 15, 'Message-ID y fecha');
check(mail.text === 'Monto: $24.890 · vence el 15', `texto del correo (${mail.text})`);
check(mail.attachments.length === 1 && mail.attachments[0]!.filename === 'boleta.pdf' && !mail.partial, 'un adjunto (el logo del HTML no cuenta) y completo');
check(partText(mail.attachments[0]!) === '%PDF-1.4 boleta', 'el adjunto se decodifica');
const page = mailHtml(mail, false);
check(!page.includes('<script') && page.includes('data:image/png;base64,') && page.includes("img-src data:;"), 'HTML: sin scripts, logo dentro, sin imágenes de internet');
check(mailHtml(mail, true).includes('img-src data: https: http:') && hasRemoteImages(mail.html) && !hasRemoteImages('<img src="cid:x">'), 'imágenes de internet solo al pedirlas');
check(parseMessage(raw.slice(0, raw.indexOf('--XX--'))).partial, 'correo cortado: se marca');
const evMail = mailEvidence(raw, 0, 77, 'yo@gmail.com');
check(evMail.evidence.subject === 'Tu boleta está lista' && evMail.evidence.messageId === 'abc123@enel.cl' && evMail.evidence.uid === 77 && evMail.evidence.attachments?.[0]?.name === 'boleta.pdf', 'evidencia del correo');
check(parseMessage('Subject: hola\n\nsolo texto').text === 'solo texto', 'correo simple sin MIME');

done();
