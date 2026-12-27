/** «Pagos del mes»: el formulario de un pago fijo y la lupa (lo que se obtuvo del banco o del correo, para validarlo). */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Alert } from '@/components/dialog';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { calculate, groupDigits } from '@/lib/calc';
import { accounts } from '@/lib/cuentas';
import { CATEGORIES, pesos } from '@/lib/finanzas';
import { finTap } from '@/lib/finanzas-haptic';
import { BILL_STATES, billState, bills, parseMatch, periodLabel, periodOf, suggestMatch, tickets, unusualAmount, type Bill, type BillTicket, type Evidence } from '@/lib/pagos';
import { runBillMatch } from '@/lib/pagos-sync';
import { uid, useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { usePalette } from '@/theme/use-palette';
import { MailView } from './pagos-correo';
import type { Go } from './tipos';
import { AmountField, Card, Choice, TextField, colorOf } from './ui';

const EMOJIS = ['💡', '💧', '🔥', '🌐', '📱', '🏠', '🏢', '💊', '💳', '🚗', '🎓', '📺', '🎵', '🛡️', '🧾'];

const fullDate = (at: number) => new Date(at).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
const dateTime = (at: number) => `${new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })} · ${new Date(at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
const kb = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

/** Un pago que se repite cada mes (nuevo o para corregir). */
export function BillForm({ initial, onDone }: { initial?: Partial<Bill>; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const custom = useFinanzas((s) => s.customCategories);
  const editing = initial?.id ? bills(records, true).find((b) => b.id === initial.id) : undefined;
  const [name, setName] = useState(initial?.name ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? '🧾');
  const [amount, setAmount] = useState(initial?.amount ? groupDigits(String(initial.amount)) : '');
  const [dueDay, setDueDay] = useState(initial?.dueDay ? String(initial.dueDay) : '');
  const [category, setCategory] = useState(initial?.category ?? 'Cuentas del hogar');
  const [accountId, setAccountId] = useState(initial?.accountId ?? '');
  const [match, setMatch] = useState((initial?.match ?? suggestMatch(initial?.name ?? '')).join(', '));
  const [matchTouched, setMatchTouched] = useState(!!initial?.match);
  const cats = [...CATEGORIES.gasto.map((c) => c.id).filter((c) => c !== 'Cargos'), ...custom.gasto];

  const rename = (text: string) => {
    setName(text);
    if (!matchTouched) setMatch(suggestMatch(text).join(', '));
  };
  const commit = () => {
    const n = name.trim();
    if (!n) return Alert.alert('Falta el nombre', 'Por ejemplo «Luz», «Arriendo» o «Internet».');
    if (bills(records, true).some((b) => b.id !== editing?.id && b.name.toLowerCase() === n.toLowerCase())) return Alert.alert('Ya existe', 'Ya tienes un pago fijo con ese nombre.');
    const day = Number(dueDay.trim());
    if (!Number.isInteger(day) || day < 1 || day > 31) return Alert.alert('Día no válido', 'Escribe el día del mes en que vence, del 1 al 31.');
    const value = amount.trim() ? calculate(amount) : 0;
    if (value === null || value < 0) return Alert.alert('Monto no válido', 'Escribe un número, o déjalo vacío si cambia cada mes.');
    finTap();
    useChat.getState().saveMoney({
      id: editing?.id ?? uid(),
      type: 'pago-fijo',
      name: n,
      emoji,
      amount: Math.round(value),
      dueDay: day,
      category,
      ...(accountId ? { accountId } : {}),
      match: parseMatch(match),
      order: editing?.order ?? bills(records, true).length,
      since: editing?.since ?? periodOf(Date.now()),
      ...(editing?.archived ? { archived: true } : {}),
    });
    // Los gastos ya anotados de este mes y del anterior que calcen quedan por validar.
    runBillMatch();
    onDone();
  };
  const remove = () => {
    if (!editing) return;
    Alert.alert(`¿Eliminar «${editing.name}»?`, 'Se borran también sus marcas de pagado de todos los meses. Los gastos del historial se quedan. Si solo dejaste de pagarlo, mejor archívalo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          const store = useChat.getState();
          for (const t of tickets(store.money)) if (t.billId === editing.id) store.removeMoney(t.id);
          store.removeMoney(editing.id);
          onDone();
        },
      },
    ]);
  };
  const archive = () => {
    if (!editing) return;
    useChat.getState().saveMoney({ ...editing, archived: !editing.archived });
    onDone();
  };

  return (
    <Screen>
      <BackHeader title={editing ? 'Editar pago fijo' : 'Nuevo pago fijo'} subtitle="Algo que pagas cada mes" />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <TextField value={name} onChange={rename} label="Nombre" placeholder="Luz, Agua, Arriendo…" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {EMOJIS.map((e) => (
            <Chip key={e} label={e} soft={emoji !== e} onPress={() => setEmoji(e)} />
          ))}
        </View>
        <AmountField value={amount} onChange={setAmount} label="Monto de cada mes (vacío si cambia)" placeholder="Variable" />
        <TextField value={dueDay} onChange={(t) => setDueDay(t.replace(/\D/g, '').slice(0, 2))} label="Día en que vence (1 a 31)" placeholder="15" />
        <T size={12} tone="muted">Categoría</T>
        <Choice items={cats.map((c) => ({ id: c, label: c }))} value={category} onChange={(c) => c && setCategory(c)} />
        <T size={12} tone="muted">Con qué cuenta lo pagas</T>
        <Choice items={accounts(records).map((a, i) => ({ id: a.id, label: a.name, color: colorOf(i) }))} value={accountId} onChange={setAccountId} none="Sin cuenta" />
        <TextField value={match} onChange={(t) => (setMatch(t), setMatchTouched(true))} label="Palabras para reconocerlo en los avisos del banco (separadas por comas)" placeholder="enel, cge" autoCapitalize="none" autoCorrect={false} />
        <T size={12} tone="muted">Cuando un aviso de tu banco o un correo nombre alguna de estas palabras, el pago queda «por validar». Sin palabras, solo se marca a mano.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill primary label="Guardar" onPress={commit} />
          <Pill label="Cancelar" onPress={onDone} />
        </View>
        {editing ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small label={editing.archived ? 'Volver a usarlo' : 'Archivar (dejé de pagarlo)'} onPress={archive} />
            <Pill small danger label="Eliminar" onPress={remove} />
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </Screen>
  );
}

function sourceLabel(t: BillTicket): string {
  const e = t.evidence;
  if (t.source === 'manual') return 'Marcado a mano';
  if (t.source === 'notificacion') return `Notificación${e?.app ? ` de ${e.app}` : ''}`;
  if (t.source === 'correo') return `Correo${e?.mailbox ? ` (${e.mailbox})` : ''}`;
  return 'Un gasto de tu historial (el aviso original no se guardó)';
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <T size={13} tone="muted" style={{ width: 92 }}>{label}</T>
      <T size={13} style={{ flex: 1 }} selectable>{value}</T>
    </View>
  );
}

/** El texto del aviso o del correo tal como se guardó. */
function EvidenceText({ evidence }: { evidence: Evidence }) {
  const pal = usePalette();
  if (!evidence.text.trim()) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, maxHeight: 320 }}>
      <ScrollView nestedScrollEnabled contentContainerStyle={{ padding: 10 }}>
        <T size={12} selectable>{evidence.text}</T>
      </ScrollView>
    </View>
  );
}

/** La lupa: estado del pago en ese mes, lo que se obtuvo y los botones para validarlo, descartarlo o marcarlo a mano. */
export function BillView({ billId, period, go, onDone }: { billId: string; period: string; go: Go; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const bill = bills(records, true).find((b) => b.id === billId);
  const [amount, setAmount] = useState(bill?.amount ? groupDigits(String(bill.amount)) : '');
  const [alsoMovement, setAlsoMovement] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  if (!bill) {
    return (
      <Screen>
        <BackHeader title="Pago" subtitle={periodLabel(period)} />
        <View style={{ padding: 16, gap: 10 }}>
          <T>Este pago fijo ya no existe.</T>
          <Pill label="Volver" onPress={onDone} />
        </View>
      </Screen>
    );
  }
  const now = Date.now();
  const s = billState(bill, tickets(records), period, now);
  const ticket = s.ticket;
  const linked = ticket?.movementId ? records.find((r) => r.id === ticket.movementId) : undefined;
  const movement = linked?.type === 'mov' ? linked : undefined;
  // Un pago de la tarjeta ligado a este pago: la cuenta es de donde salió la plata (vacía si el aviso no la decía).
  const paidFrom = linked?.type === 'transfer' ? linked.from || undefined : undefined;
  const account = accounts(records, true).find((a) => a.id === (movement?.accountId ?? paidFrom ?? bill.accountId));
  const evidence = ticket?.evidence;
  const store = useChat.getState();

  const validate = () => (finTap(), ticket && store.saveMoney({ ...ticket, status: 'pagada' }));
  const reject = () => {
    if (!ticket) return;
    Alert.alert('¿No corresponde a este pago?', 'Vuelve a quedar pendiente y ese gasto no se le vuelve a proponer. El gasto sigue en tu historial.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'No corresponde', style: 'destructive', onPress: () => store.saveMoney({ ...ticket, status: 'descartada' }) },
    ]);
  };
  const untick = () => {
    if (!ticket) return;
    // Lo marcado a mano se borra; lo que llegó del banco vuelve a «por validar».
    if (ticket.source === 'manual') store.removeMoney(ticket.id);
    else store.saveMoney({ ...ticket, status: 'por-validar' });
  };
  const markPaid = () => {
    const value = amount.trim() ? calculate(amount) : null;
    if (value === null || value <= 0) return Alert.alert('Falta el monto', 'Escribe cuánto pagaste.');
    finTap();
    const at = periodOf(now) === period ? now : Math.min(now, s.due);
    let movementId: string | undefined;
    if (alsoMovement) {
      movementId = uid();
      store.saveMoney({ id: movementId, type: 'mov', kind: 'gasto', amount: Math.round(value), who: bill.name, account: '', ...(bill.accountId ? { accountId: bill.accountId } : {}), category: bill.category, at });
    }
    store.saveMoney({ id: uid(), type: 'pago-mes', billId: bill.id, period, status: 'pagada', amount: Math.round(value), at, source: 'manual', ...(movementId ? { movementId } : {}) });
  };

  if (mailOpen && evidence) return <MailView evidence={evidence} onDone={() => setMailOpen(false)} />;

  const info = BILL_STATES[s.state];
  return (
    <Screen>
      <BackHeader title={`${bill.emoji} ${bill.name}`} subtitle={periodLabel(period)} />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card>
          <T size={18} weight="semibold">{`${info.emoji} ${info.label}`}</T>
          <Row label="Vence" value={fullDate(s.due)} />
          <Row label="De cada mes" value={bill.amount ? pesos(bill.amount) : 'Variable'} />
          <Row label="Categoría" value={bill.category} />
          {account ? <Row label="Cuenta" value={account.name} /> : null}
          {bill.archived ? <T size={12} tone="muted">Archivado: ya no aparece en los meses nuevos.</T> : null}
        </Card>

        {ticket ? (
          <Card title={ticket.status === 'por-validar' ? '🔍 Lo que llegó' : ticket.source === 'manual' ? 'Pago anotado' : '🔍 Lo que llegó (validado)'}>
            <Row label="Monto" value={pesos(ticket.amount)} />
            {unusualAmount(bill, ticket.amount) ? <T size={12}>{`⚠️ Es distinto de lo de cada mes (${pesos(bill.amount)}). Revisa que sea este pago.`}</T> : null}
            {ticket.who ? <Row label="Descripción" value={ticket.who} /> : null}
            <Row label="Fecha" value={dateTime(ticket.at)} />
            {movement?.account ? <Row label="Banco" value={movement.account} /> : null}
            <Row label="Origen" value={sourceLabel(ticket)} />
            {evidence?.from ? <Row label="De" value={evidence.from} /> : null}
            {evidence?.subject ? <Row label="Asunto" value={evidence.subject} /> : null}
            {evidence?.date && evidence.source === 'correo' ? <Row label="Recibido" value={dateTime(evidence.date)} /> : null}
            {evidence?.attachments?.length ? <Row label="Adjuntos" value={evidence.attachments.map((a) => `${a.name} (${kb(a.size)})`).join('\n')} /> : null}
            {evidence ? <EvidenceText evidence={evidence} /> : null}
            {evidence?.source === 'correo' && (evidence.messageId || evidence.uid !== undefined) ? (
              <View style={{ flexDirection: 'row' }}>
                <Pill small icon="search" label={evidence.attachments?.length ? 'Ver el correo y sus adjuntos' : 'Ver el correo original'} onPress={() => setMailOpen(true)} />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {ticket.status === 'por-validar' ? <Pill primary label="Validar" onPress={validate} /> : null}
              {ticket.status === 'por-validar' ? <Pill label="No corresponde" onPress={reject} /> : null}
              {ticket.status === 'pagada' ? <Pill label="Desmarcar" onPress={untick} /> : null}
              {movement ? <Pill small label="Ver el gasto" onPress={() => go({ t: 'mov', initial: movement })} /> : null}
              {linked?.type === 'transfer' ? <Pill small label="Ver el pago de la tarjeta" onPress={() => go({ t: 'transfer', initial: linked })} /> : null}
            </View>
          </Card>
        ) : (
          <Card title="Marcar pagado">
            <AmountField value={amount} onChange={setAmount} label="Cuánto pagaste" />
            <Chip label={alsoMovement ? '✓ Anotar también el gasto en el historial' : 'Anotar también el gasto en el historial'} soft={!alsoMovement} onPress={() => setAlsoMovement(!alsoMovement)} />
            <T size={12} tone="muted">Actívalo si lo pagaste en efectivo o por algo que no avisa. Si tu banco avisa el pago, déjalo apagado: el gasto entra solo y se anotaría dos veces.</T>
            <View style={{ flexDirection: 'row' }}>
              <Pill primary label="Marcar pagado" onPress={markPaid} />
            </View>
          </Card>
        )}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill small label="Editar pago fijo" onPress={() => go({ t: 'pago', initial: bill })} />
          <Pill small label="Volver" onPress={onDone} />
        </View>
      </KeyboardAwareScrollView>
    </Screen>
  );
}
