/** Formularios de Finanzas: movimiento, transferencia, ajuste de saldo y cuenta. Cada uno guarda y avisa con `onDone`. */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Alert } from '@/components/dialog';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { amountNotice, amountOf, calculate } from '@/lib/calc';
import { ACCOUNT_KINDS, accounts, adjustmentFor, balance, cardOwner, movementDelta, overdraws, parseCards, type Account, type AccountKind, type Transfer } from '@/lib/cuentas';
import { CATEGORIES, categorize, emojiFor, movements, pesos, type MoneyKind, type Movement } from '@/lib/finanzas';
import { finTap } from '@/lib/finanzas-haptic';
import { uid, useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { Card, AmountField, Choice, TextField, colorOf } from './ui';

const dayLabel = (at: number) => new Date(at).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });

/** Fecha con «‹ ›» para moverse de a un día (nunca al futuro). */
export function DayField({ at, onChange }: { at: number; onChange: (at: number) => void }) {
  const move = (n: number) => {
    const d = new Date(at);
    d.setDate(d.getDate() + n);
    if (d.getTime() <= Date.now() + 3600_000) onChange(d.getTime());
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Chip label="‹" soft onPress={() => move(-1)} />
      <T weight="semibold">{dayLabel(at)}</T>
      <Chip label="›" soft onPress={() => move(1)} />
    </View>
  );
}

const save = (r: Parameters<ReturnType<typeof useChat.getState>['saveMoney']>[0]) => (finTap(), useChat.getState().saveMoney(r));
const accountChoices = (records: ReturnType<typeof useChat.getState>['money']) => accounts(records).map((a, i) => ({ id: a.id, label: a.name, color: colorOf(i) }));

/** Un gasto o un ingreso (nuevo o para corregir). */
export function EntryForm({ initial, onDone }: { initial: Partial<Movement> & { kind: MoneyKind }; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const custom = useFinanzas((s) => s.customCategories);
  const [kind, setKind] = useState<MoneyKind>(initial.kind);
  const [amount, setAmount] = useState(initial.amount ? String(initial.amount) : '');
  const [extra, setExtra] = useState(initial.extra ? String(initial.extra) : '');
  const [who, setWho] = useState(initial.who ?? '');
  const [category, setCategory] = useState(initial.category ?? 'Otros');
  const [accountId, setAccountId] = useState(initial.accountId ?? '');
  const [at, setAt] = useState(initial.at ?? Date.now());
  const [place, setPlace] = useState(initial.place ?? '');
  const [detail, setDetail] = useState(initial.detail ?? '');
  const [adding, setAdding] = useState<string | null>(null);
  const list = useMemo(() => movements(records), [records]);
  const names = useMemo(() => [...new Set(list.filter((m) => m.kind === kind && m.who).map((m) => m.who))], [list, kind]);
  const hints = who.trim() ? names.filter((n) => n.toLowerCase().includes(who.trim().toLowerCase()) && n !== who).slice(0, 4) : [];
  const cats = [...CATEGORIES[kind].map((c) => c.id), ...custom[kind]];

  const pickWho = (name: string) => {
    setWho(name);
    setCategory(categorize(name, kind, list));
  };
  const commit = () => {
    const value = amountOf(amount);
    if (!value) return Alert.alert(...amountNotice(amount, 'Escribe cuánto fue (puedes usar una cuenta: 12000+4500).'));
    const charge = kind === 'gasto' ? (amountOf(extra) ?? 0) : 0;
    const m: Movement = { id: initial.id ?? uid(), type: 'mov', kind, amount: value, category, who: who.trim(), account: initial.account ?? '', at, ...(accountId ? { accountId } : {}), ...(place.trim() ? { place: place.trim() } : {}), ...(detail.trim() ? { detail: detail.trim() } : {}), ...(charge ? { extra: charge } : {}), ...(initial.archived ? { archived: true } : {}) };
    // Sin la versión vieja de este movimiento, el aviso de sobregiro cuenta lo que ya estaba descontado.
    const others = records.filter((r) => r.id !== m.id);
    if (accountId && kind === 'gasto' && overdraws(accountId, movementDelta(m), others)) {
      return Alert.alert('Esta cuenta quedaría bajo cero', `${pesos(balance(accountId, others))} − ${pesos(value + charge)}. ¿Guardar igual?`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Guardar', onPress: () => (save(m), onDone()) },
      ]);
    }
    save(m);
    onDone();
  };
  const addCategory = () => {
    const name = (adding ?? '').trim();
    if (name && !cats.includes(name)) useFinanzas.getState().set({ customCategories: { ...custom, [kind]: [...custom[kind], name] } });
    if (name) setCategory(name);
    setAdding(null);
  };

  return (
    <Screen>
      <BackHeader title={initial.id ? 'Corregir movimiento' : 'Anotar'} subtitle={dayLabel(at)} />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['gasto', 'ingreso'] as MoneyKind[]).map((k) => (
            <Chip key={k} label={`${kind === k ? '● ' : ''}${k === 'gasto' ? 'Gasto' : 'Ingreso'}`} soft={kind !== k} onPress={() => (setKind(k), setCategory(categorize(who, k, list)))} />
          ))}
        </View>
        <AmountField value={amount} onChange={setAmount} autoFocus={!initial.id} />
        <TextField value={who} onChange={setWho} label={kind === 'gasto' ? 'Pagado a' : 'Recibido de'} placeholder="Comercio o persona" />
        {hints.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {hints.map((h) => (
              <Chip key={h} label={h} soft onPress={() => pickWho(h)} />
            ))}
          </View>
        ) : null}
        <T size={12} tone="muted">Categoría</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {cats.map((c) => (
            <Chip key={c} label={`${emojiFor(c)} ${c}`} soft={category !== c} onPress={() => setCategory(c)} />
          ))}
          <Chip label="＋ Nueva" soft onPress={() => setAdding(adding === null ? '' : null)} />
        </View>
        {adding !== null ? (
          <View style={{ gap: 8 }}>
            <TextField value={adding} onChange={setAdding} placeholder="Nombre de la categoría" />
            <View style={{ flexDirection: 'row' }}>
              <Pill small primary label="Agregar" onPress={addCategory} />
            </View>
          </View>
        ) : null}
        {accounts(records).length ? (
          <>
            <T size={12} tone="muted">{kind === 'gasto' ? 'Pagado con' : 'Entró en'}</T>
            <Choice items={accountChoices(records)} value={accountId} onChange={setAccountId} none="Sin cuenta" />
          </>
        ) : null}
        {kind === 'gasto' ? <AmountField value={extra} onChange={setExtra} label="Cargo aparte (IVA, propina, comisión)" placeholder="Opcional" /> : null}
        <DayField at={at} onChange={setAt} />
        <TextField value={place} onChange={setPlace} label="Comuna o ciudad (opcional)" placeholder="Ñuñoa" />
        <TextField value={detail} onChange={setDetail} multiline label="Detalle de la compra (opcional)" placeholder="Qué compraste" />
      </KeyboardAwareScrollView>
      {/* P121: «Guardar» y «Cancelar» fijos abajo, siempre a la vista (hallazgo 41). */}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
        <Pill primary label="Guardar" onPress={commit} />
        <Pill label="Cancelar" onPress={onDone} />
      </View>
    </Screen>
  );
}

/** Pasar plata entre tus cuentas: no es un gasto; el cargo (cajero, comisión) sí lo es. */
export function TransferForm({ initial, onDone }: { initial?: Transfer; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const list = accounts(records);
  const [from, setFrom] = useState(initial?.from ?? list[0]?.id ?? '');
  const [to, setTo] = useState(initial?.to ?? list[1]?.id ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [charge, setCharge] = useState(initial?.charge ? String(initial.charge) : '');
  const [at, setAt] = useState(initial?.at ?? Date.now());
  const commit = () => {
    const value = amountOf(amount);
    if (!from || !to || from === to) return Alert.alert('Elige dos cuentas distintas', 'Una de origen y otra de destino.');
    if (!value) return Alert.alert(...amountNotice(amount, 'Escribe cuánto pasaste.'));
    const fee = amountOf(charge) ?? 0;
    const t: Transfer = { id: initial?.id ?? uid(), type: 'transfer', from, to, amount: value, ...(fee ? { charge: fee } : {}), at, ...(initial?.cardPayment ? { cardPayment: true as const } : {}) };
    const others = records.filter((r) => r.id !== t.id);
    const done = () => (save(t), onDone());
    if (overdraws(from, -(value + fee), others)) {
      return Alert.alert('La cuenta de origen quedaría bajo cero', '¿Pasar la plata igual?', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Pasar', onPress: done }]);
    }
    done();
  };
  const items = accountChoices(records);
  return (
    <Screen>
      <BackHeader title="Transferir" subtitle="Entre tus cuentas" />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {list.length < 2 ? <T size={13} tone="muted">Necesitas al menos dos cuentas. Créalas en Patrimonio.</T> : null}
        <T size={12} tone="muted">Desde</T>
        <Choice items={items} value={from} onChange={(id) => setFrom(id)} />
        <T size={12} tone="muted">Hacia</T>
        <Choice items={items} value={to} onChange={(id) => setTo(id)} />
        <AmountField value={amount} onChange={setAmount} autoFocus />
        <AmountField value={charge} onChange={setCharge} label="Cargo de la transferencia (opcional)" placeholder="Comisión del cajero, por ejemplo" />
        <DayField at={at} onChange={setAt} />
      </KeyboardAwareScrollView>
      {/* P121: «Guardar» y «Cancelar» fijos abajo, siempre a la vista (hallazgo 41). */}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
        <Pill primary label="Guardar" onPress={commit} />
        <Pill label="Cancelar" onPress={onDone} />
      </View>
    </Screen>
  );
}

/** «Mi cuenta no coincide»: escribes lo que de verdad hay y se anota la diferencia. */
export function AdjustForm({ accountId, onDone }: { accountId?: string; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const list = accounts(records);
  const [id, setId] = useState(accountId ?? list[0]?.id ?? '');
  const [real, setReal] = useState('');
  const now = id ? balance(id, records) : 0;
  const isCard = list.find((a) => a.id === id)?.kind === 'credito';
  const value = real.trim() ? calculate(real) : null;
  const diff = value === null ? null : value - now;
  const commit = () => {
    if (!id) return Alert.alert('Elige una cuenta', 'Primero crea una en Patrimonio.');
    if (value === null) return Alert.alert(isCard ? 'Falta el cupo' : 'Falta lo que hay', isCard ? 'Escribe el cupo disponible que muestra el banco.' : 'Escribe cuánta plata tiene de verdad la cuenta.');
    const change = adjustmentFor(id, value, records);
    if (change === 0) return onDone();
    save({ id: uid(), type: 'ajuste', account: id, diff: change, at: Date.now() });
    onDone();
  };
  return (
    <Screen>
      <BackHeader title="Ajustar saldo" subtitle="Que coincida con la realidad" />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Choice items={accountChoices(records)} value={id} onChange={(x) => setId(x)} />
        <Card>
          <T size={12} tone="muted">{isCard ? 'Cupo disponible según la app' : 'Según la app'}</T>
          <T weight="semibold" size={26}>{pesos(now)}</T>
        </Card>
        <AmountField value={real} onChange={setReal} label={isCard ? 'Cupo disponible de verdad' : 'Lo que hay de verdad'} placeholder={isCard ? 'Cupo disponible hoy' : 'Saldo real hoy'} autoFocus />
        {diff !== null && diff !== 0 ? <T size={13}>{`Se anotará un ajuste de ${diff > 0 ? '+' : '−'}${pesos(Math.abs(diff))}.`}</T> : null}
        {diff === 0 ? <T size={13} tone="muted">Ya coincide: no hace falta ajustar.</T> : null}
        <T size={12} tone="muted">¿Se te olvidó anotar varios días? Ajusta el saldo hoy y anota las boletas cuando las encuentres: el ajuste se compensa solo.</T>
      </KeyboardAwareScrollView>
      {/* P121: «Guardar» y «Cancelar» fijos abajo, siempre a la vista (hallazgo 41). */}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
        <Pill primary label="Guardar" onPress={commit} />
        <Pill label="Cancelar" onPress={onDone} />
      </View>
    </Screen>
  );
}

/** Las cuentas que pueden tener tarjeta: sus compras llegan por aviso del banco con los 4 últimos dígitos. */
const CARD_KINDS: AccountKind[] = ['credito', 'banco', 'billetera'];

/** Una cuenta: banco, billetera, efectivo, tarjeta de crédito, ahorro. */
export function AccountForm({ initial, onDone }: { initial?: Account; onDone: () => void }) {
  const records = useChat((s) => s.money);
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(initial?.kind ?? 'banco');
  const [start, setStart] = useState('');
  const [cardsText, setCardsText] = useState(initial?.cards?.join(', ') ?? '');
  const [limitText, setLimitText] = useState(initial?.limit ? String(initial.limit) : '');
  const hasCards = CARD_KINDS.includes(kind);
  const commit = () => {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Por ejemplo «Cuenta RUT» o «Efectivo».');
    if (accounts(records, true).some((a) => a.id !== initial?.id && a.name.toLowerCase() === name.trim().toLowerCase())) return Alert.alert('Ya existe', 'Ya tienes una cuenta con ese nombre.');
    const initialBalance = start.trim() ? calculate(start) : 0;
    if (initialBalance === null) return Alert.alert('Saldo no válido', 'Escribe un número, o déjalo vacío.');
    const limit = kind === 'credito' && limitText.trim() ? calculate(limitText) : undefined;
    if (limit === null || (limit !== undefined && limit <= 0)) return Alert.alert('Cupo total no válido', 'Escribe el cupo total de la tarjeta (un número mayor que cero), o déjalo vacío.');
    const cards = hasCards ? parseCards(cardsText) : [];
    if (cards === null) return Alert.alert('Tarjeta no válida', 'Escribe los 4 últimos dígitos, por ejemplo 1234. Si tienes más de una tarjeta en esta cuenta, sepáralas con una coma.');
    for (const card of cards) {
      const owner = cardOwner(records, card, initial?.id);
      if (owner) return Alert.alert('Esa tarjeta ya está', `Los dígitos ${card} ya los tiene la cuenta «${owner.name}». Cada tarjeta va en una sola cuenta.`);
    }
    const order = initial?.order ?? accounts(records, true).length;
    save({ id: initial?.id ?? uid(), type: 'cuenta', name: name.trim(), kind, start: initial ? initial.start : initialBalance, order, ...(initial?.archived ? { archived: true } : {}), ...(cards.length ? { cards } : {}), ...(limit ? { limit } : {}) });
    onDone();
  };
  return (
    <Screen>
      <BackHeader title={initial ? 'Editar cuenta' : 'Nueva cuenta'} subtitle="Dónde está tu plata" />
      <KeyboardAwareScrollView bottomOffset={80} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <TextField value={name} onChange={setName} label="Nombre" placeholder="Cuenta RUT, Efectivo, Tarjeta…" />
        <T size={12} tone="muted">Tipo</T>
        <Choice items={ACCOUNT_KINDS.map((k) => ({ id: k.id, label: `${k.emoji} ${k.label}` }))} value={kind} onChange={(k) => k && setKind(k)} />
        {initial ? (
          <T size={12} tone="muted">El saldo se cambia con «Ajustar saldo»: así queda anotada la diferencia.</T>
        ) : (
          <AmountField value={start} onChange={setStart} label={kind === 'credito' ? 'Cupo disponible hoy' : 'Lo que tiene hoy'} placeholder="0" />
        )}
        {kind === 'credito' ? (
          <>
            <AmountField value={limitText} onChange={setLimitText} label="Cupo total (opcional)" placeholder="Lo que te presta el banco" />
            <T size={12} tone="muted">El cupo disponible es lo que te queda por gastar, como lo muestra el banco: cada compra lo baja y cada pago lo sube. Con el cupo total, Patrimonio calcula cuánto debes.</T>
          </>
        ) : null}
        {hasCards ? (
          <>
            <TextField value={cardsText} onChange={setCardsText} label="Últimos 4 dígitos (opcional)" placeholder="1234" keyboardType="numbers-and-punctuation" autoCorrect={false} />
            <T size={12} tone="muted">{kind === 'banco' ? 'Los avisos del banco los traen («con cargo a Cuenta ****1234» o el de la tarjeta de débito)' : 'Los avisos del banco los traen («Tarjeta de Crédito ****1234»)'}: así cada compra que llega sola se descuenta de esta cuenta, aunque tengas otras del mismo banco. Si hay más de un número (adicional, virtual, cuenta y tarjeta), sepáralos con una coma.</T>
          </>
        ) : null}
      </KeyboardAwareScrollView>
      {/* P121: «Guardar» y «Cancelar» fijos abajo, siempre a la vista (hallazgo 41). */}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
        <Pill primary label="Guardar" onPress={commit} />
        <Pill label="Cancelar" onPress={onDone} />
      </View>
    </Screen>
  );
}
