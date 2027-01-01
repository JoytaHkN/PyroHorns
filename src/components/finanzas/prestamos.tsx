/** Préstamos por persona y otros activos (como en Tally): entregas con fechas, pagos parciales, perdonar y reabrir. */
import { useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { amountNotice, amountOf } from '@/lib/calc';
import { accounts, drawsLeft, loans, overpaid, remaining, type Asset, type Loan } from '@/lib/cuentas';
import { pesos } from '@/lib/finanzas';
import { uid, useChat } from '@/store/chat';
import { DayField } from './formularios';
import { AmountField, Choice, Money, TextField, colorOf } from './ui';

const dayShort = (at: number) => new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
const choices = (records: ReturnType<typeof useChat.getState>['money']) => accounts(records).map((a, i) => ({ id: a.id, label: a.name, color: colorOf(i) }));
const DAY = 86_400_000;

/** Un préstamo nuevo: a quién, en qué sentido, cuánto, hasta cuándo y por qué cuenta. */
export function LoanForm({ onDone }: { onDone: (id?: string) => void }) {
  const records = useChat((s) => s.money);
  const [person, setPerson] = useState('');
  const [direction, setDirection] = useState<Loan['direction']>('me-deben');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState<number | null>(null);
  const [account, setAccount] = useState('');
  const [at, setAt] = useState(Date.now());
  const known = [...new Set(loans(records).map((l) => l.person))].filter((p) => p.toLowerCase().includes(person.trim().toLowerCase()) && p !== person).slice(0, 4);
  const commit = () => {
    const value = amountOf(amount);
    if (!person.trim()) return Alert.alert('Falta la persona', '¿A quién le prestaste o quién te prestó?');
    if (!value) return Alert.alert(...amountNotice(amount, 'Escribe cuánto fue.'));
    const existing = loans(records).find((l) => !l.closed && l.direction === direction && l.person.toLowerCase() === person.trim().toLowerCase());
    const draw = { id: uid(), amount: value, at, ...(due ? { due } : {}), ...(account ? { account } : {}) };
    if (existing) {
      useChat.getState().saveMoney({ ...existing, draws: [...existing.draws, draw] });
      return onDone(existing.id);
    }
    const loan: Loan = { id: uid(), type: 'prestamo', person: person.trim(), direction, draws: [draw], payments: [], at };
    useChat.getState().saveMoney(loan);
    onDone(loan.id);
  };
  return (
    <Screen>
      <BackHeader title="Nuevo préstamo" subtitle="Lo que prestaste o te prestaron" />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={`${direction === 'me-deben' ? '● ' : ''}Presté`} soft={direction !== 'me-deben'} onPress={() => setDirection('me-deben')} />
          <Chip label={`${direction === 'debo' ? '● ' : ''}Me prestaron`} soft={direction !== 'debo'} onPress={() => setDirection('debo')} />
        </View>
        <TextField value={person} onChange={setPerson} label="Persona" placeholder="Nombre" />
        {known.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {known.map((k) => (
              <Chip key={k} label={k} soft onPress={() => setPerson(k)} />
            ))}
          </View>
        ) : null}
        <AmountField value={amount} onChange={setAmount} autoFocus />
        <T size={12} tone="muted">Fecha de pago</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label="Sin fecha" soft={due !== null} onPress={() => setDue(null)} />
          {[7, 15, 30, 60].map((d) => (
            <Chip key={d} label={`En ${d} días`} soft={due === null || Math.abs(due - (Date.now() + d * DAY)) > DAY} onPress={() => setDue(Date.now() + d * DAY)} />
          ))}
        </View>
        {due ? <T size={13}>{`Vence el ${dayShort(due)}`}</T> : null}
        {accounts(records).length ? (
          <>
            <T size={12} tone="muted">{direction === 'me-deben' ? 'Sale de' : 'Entra a'}</T>
            <Choice items={choices(records)} value={account} onChange={setAccount} none="Sin cuenta" />
          </>
        ) : null}
        <DayField at={at} onChange={setAt} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill primary label="Guardar" onPress={commit} />
          <Pill label="Cancelar" onPress={() => onDone()} />
        </View>
      </KeyboardAwareScrollView>
    </Screen>
  );
}

/** Un préstamo: lo que falta, sus entregas, sus pagos, y las acciones. */
export function LoanView({ id, onDone }: { id: string; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const undo = useUndo();
  const loan = loans(records).find((l) => l.id === id);
  const [pay, setPay] = useState<{ amount: string; account: string; at: number } | null>(null);
  const [more, setMore] = useState<{ amount: string; due: number | null } | null>(null);
  if (!loan) return <Screen><BackHeader title="Préstamo" subtitle="" /><T style={{ padding: 16 }}>Este préstamo ya no existe.</T></Screen>;
  const borrowed = loan.direction === 'debo';
  const left = remaining(loan);
  const save = (l: Loan) => useChat.getState().saveMoney(l);

  const recordPayment = () => {
    if (!pay) return;
    const value = amountOf(pay.amount);
    if (!value) return Alert.alert(...amountNotice(pay.amount, 'Escribe cuánto se pagó.'));
    const payment = { id: uid(), amount: value, at: pay.at, ...(pay.account ? { account: pay.account } : {}) };
    const next = { ...loan, payments: [...loan.payments, payment] };
    const extra = overpaid(next);
    const finish = (l: Loan) => (save(l), setPay(null));
    if (extra > 0 && !loan.closed) {
      return Alert.alert('Se pagó más de lo que faltaba', `Sobran ${pesos(extra)}. ¿Qué fue?`, [
        { text: 'Un cargo o interés', onPress: () => finish({ ...next, draws: [...next.draws, { id: uid(), amount: extra, at: pay.at }] }) },
        {
          text: 'Un préstamo al revés',
          onPress: () => {
            finish({ ...loan, payments: [...loan.payments, { ...payment, amount: value - extra }] });
            save({ id: uid(), type: 'prestamo', person: loan.person, direction: borrowed ? 'me-deben' : 'debo', draws: [{ id: uid(), amount: extra, at: pay.at, ...(pay.account ? { account: pay.account } : {}) }], payments: [], at: pay.at });
          },
        },
        { text: 'Cancelar', style: 'cancel' },
      ]);
    }
    finish(left - value <= 0 ? { ...next, closed: 'pagado' } : next);
  };
  const addDraw = () => {
    if (!more) return;
    const value = amountOf(more.amount);
    if (!value) return Alert.alert(...amountNotice(more.amount, 'Escribe cuánto es.'));
    save({ ...loan, closed: undefined, draws: [...loan.draws, { id: uid(), amount: value, at: Date.now(), ...(more.due ? { due: more.due } : {}) }] } as Loan);
    setMore(null);
  };
  const forgive = () =>
    Alert.alert(borrowed ? 'Te lo perdonaron' : 'Darlo por perdido', `Lo que faltaba (${pesos(left)}) deja de contar en tu patrimonio.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', onPress: () => save({ ...loan, closed: 'perdonado' }) },
    ]);
  const remove = () =>
    Alert.alert('¿Borrar el préstamo?', 'Se borran también sus pagos.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          useChat.getState().removeMoney(loan.id);
          onDone();
          undo('Préstamo borrado', () => useChat.getState().saveMoney(loan));
        },
      },
    ]);

  return (
    <Screen>
      <BackHeader title={loan.person} subtitle={borrowed ? 'Me prestó' : 'Le presté'} />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 4 }}>
          <T size={12} tone="muted">{loan.closed === 'pagado' ? 'Pagado' : loan.closed === 'perdonado' ? (borrowed ? 'Perdonado' : 'Dado por perdido') : borrowed ? 'Debo' : 'Me debe'}</T>
          <Money value={left} size={32} weight="bold" />
          <T size={12} tone="muted">{`De ${pesos(loan.draws.reduce((n, d) => n + d.amount, 0))} · pagado ${pesos(loan.payments.reduce((n, p) => n + p.amount, 0))}`}</T>
        </Glass>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {!loan.closed ? <Pill primary label="Registrar pago" onPress={() => setPay({ amount: '', account: '', at: Date.now() })} /> : <Pill primary label="Reabrir" onPress={() => save({ ...loan, closed: undefined } as Loan)} />}
          <Pill label="Otra entrega" onPress={() => setMore({ amount: '', due: null })} />
          {!loan.closed ? <Pill label={borrowed ? 'Me lo perdonaron' : 'Darlo por perdido'} onPress={forgive} /> : null}
        </View>
        {pay ? (
          <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
            <AmountField value={pay.amount} onChange={(amount) => setPay({ ...pay, amount })} label="Monto del pago" autoFocus />
            {accounts(records).length ? <Choice items={choices(records)} value={pay.account} onChange={(account) => setPay({ ...pay, account })} none="Sin cuenta" /> : null}
            <DayField at={pay.at} onChange={(at) => setPay({ ...pay, at })} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small primary label="Guardar pago" onPress={recordPayment} />
              <Pill small label="Cancelar" onPress={() => setPay(null)} />
            </View>
          </Glass>
        ) : null}
        {more ? (
          <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
            <AmountField value={more.amount} onChange={(amount) => setMore({ ...more, amount })} label="Monto de la entrega" autoFocus />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip label="Sin fecha" soft={more.due !== null} onPress={() => setMore({ ...more, due: null })} />
              {[7, 15, 30].map((d) => (
                <Chip key={d} label={`En ${d} días`} soft onPress={() => setMore({ ...more, due: Date.now() + d * DAY })} />
              ))}
            </View>
            {more.due ? <T size={13}>{`Vence el ${dayShort(more.due)}`}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small primary label="Guardar" onPress={addDraw} />
              <Pill small label="Cancelar" onPress={() => setMore(null)} />
            </View>
          </Glass>
        ) : null}
        <T weight="semibold">Entregas</T>
        {drawsLeft(loan).map(({ draw, left: l }) => (
          <Glass key={draw.id} style={{ borderRadius: 16, padding: 12, gap: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight="semibold">{pesos(draw.amount)}</T>
              <T size={13}>{l > 0 ? `Falta ${pesos(l)}` : 'Pagada'}</T>
            </View>
            <T size={12} tone="muted">{`${dayShort(draw.at)}${draw.due ? ` · vence ${dayShort(draw.due)}` : ''}`}</T>
          </Glass>
        ))}
        {loan.payments.length ? <T weight="semibold">Pagos</T> : null}
        {loan.payments.map((p) => (
          <Glass key={p.id} style={{ borderRadius: 16, padding: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T>{dayShort(p.at)}</T>
              <T weight="semibold">{pesos(p.amount)}</T>
            </View>
          </Glass>
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill small label="Borrar préstamo" onPress={remove} />
          <Pill small label="Volver" onPress={onDone} />
        </View>
      </KeyboardAwareScrollView>
    </Screen>
  );
}

/** Algo que tienes y vale plata, fuera de las cuentas. */
export function AssetForm({ initial, onDone }: { initial?: Asset; onDone: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [value, setValue] = useState(initial ? String(initial.value) : '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? '💎');
  const undo = useUndo();
  const commit = () => {
    const v = amountOf(value);
    if (!name.trim() || !v) return Alert.alert('Faltan datos', 'Escribe el nombre y cuánto vale.');
    useChat.getState().saveMoney({ id: initial?.id ?? uid(), type: 'activo', name: name.trim(), value: v, emoji: emoji.trim() || '💎' });
    onDone();
  };
  const remove = () => {
    if (!initial) return;
    useChat.getState().removeMoney(initial.id);
    onDone();
    undo('Activo borrado', () => useChat.getState().saveMoney(initial));
  };
  return (
    <Screen>
      <BackHeader title={initial ? 'Editar activo' : 'Nuevo activo'} subtitle="Un computador, oro, un auto…" />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <TextField value={name} onChange={setName} label="Nombre" placeholder="Notebook" />
        <TextField value={emoji} onChange={setEmoji} label="Emoji" placeholder="💎" />
        <AmountField value={value} onChange={setValue} label="Cuánto vale hoy" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill primary label="Guardar" onPress={commit} />
          <Pill label="Cancelar" onPress={onDone} />
          {initial ? <Pill label="Borrar" onPress={remove} /> : null}
        </View>
      </KeyboardAwareScrollView>
    </Screen>
  );
}
