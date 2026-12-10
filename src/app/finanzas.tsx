import { File } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, TextInput, View } from 'react-native';
import { BankSources } from '@/components/bank-sources';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { advicePrompt, alerts, budgets, CATEGORIES, categorize, emojiFor, movements, parseBankMail, pesos, summarize, type MoneyKind, type Movement } from '@/lib/finanzas';
import { errorSummary } from '@/lib/log';
import { pickDocuments } from '@/lib/pick';
import { uid, useChat } from '@/store/chat';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

interface Draft {
  id: string;
  kind: MoneyKind;
  amount: string;
  who: string;
  category: string;
  account: string;
  at: number;
}

const blank = (): Draft => ({ id: uid(), kind: 'gasto', amount: '', who: '', category: 'Otros', account: '', at: Date.now() });
const day = (at: number) => new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
const digits = (text: string) => Number(text.replace(/\D/g, ''));

/** Finanzas: lo que entra y sale, desde los correos del banco o anotado a mano. Todo queda cifrado en el teléfono. */
export default function Finanzas() {
  const pal = usePalette();
  const records = useChat((s) => s.money);
  const list = useMemo(() => movements(records), [records]);
  const [back, setBack] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const [limit, setLimit] = useState<{ category: string; amount: string } | null>(null);
  const [advice, setAdvice] = useState('');
  const [thinking, setThinking] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const today = new Date();
  const month = new Date(today.getFullYear(), today.getMonth() - back, 1);
  const written = month.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
  // Solo la primera en mayúscula: «Diciembre de 2026», no «Diciembre De 2026».
  const label = written.charAt(0).toUpperCase() + written.slice(1);
  const sum = summarize(list, month);
  const warnings = back === 0 ? alerts(records, today) : [];
  const shown = list.filter((m) => new Date(m.at).getMonth() === month.getMonth() && new Date(m.at).getFullYear() === month.getFullYear());
  useEffect(() => () => stop.current?.abort(), []);

  const input = { borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui, fontSize: 15 } as const;

  const fromMail = (text: string) => {
    const mail = parseBankMail(text);
    if (!mail) return Alert.alert('No encontré un monto', 'Pega el texto completo del aviso del banco, o anótalo a mano.');
    setPaste(null);
    setDraft({ id: uid(), kind: mail.kind, amount: String(mail.amount), who: mail.who, account: mail.account, category: categorize(mail.who, mail.kind, list), at: mail.at ?? Date.now() });
  };
  // Un correo compartido desde la app de correo llega con su texto.
  const shared = useLocalSearchParams<{ correo?: string; t?: string }>();
  useEffect(() => {
    if (shared.correo) fromMail(shared.correo);
  }, [shared.t]);

  const importFiles = async () => {
    try {
      const picked = await pickDocuments({ multiple: true });
      if (!picked.length) return;
      let added = 0;
      let repeated = 0;
      const unread: string[] = [];
      for (const doc of picked) {
        const mail = parseBankMail(await new File(doc.uri).text());
        if (!mail) {
          unread.push(doc.name);
          continue;
        }
        const at = mail.at ?? (doc.modified || Date.now());
        const known = movements(useChat.getState().money).some((m) => m.amount === mail.amount && m.who === mail.who && Math.abs(m.at - at) < 60_000);
        if (known) {
          repeated++;
          continue;
        }
        useChat.getState().saveMoney({ id: uid(), type: 'mov', kind: mail.kind, amount: mail.amount, who: mail.who, account: mail.account, category: categorize(mail.who, mail.kind, movements(useChat.getState().money)), at });
        added++;
      }
      Alert.alert('Correos', [`${added} movimientos nuevos${repeated ? `, ${repeated} ya estaban` : ''}. Revísalos abajo: toca uno para corregirlo.`, ...(unread.length ? [`Sin monto: ${unread.slice(0, 5).join(', ')}`] : [])].join('\n'));
    } catch (e) {
      Alert.alert('No se pudo leer', e instanceof Error ? e.message : errorSummary(e));
    }
  };

  const save = () => {
    if (!draft) return;
    const amount = digits(draft.amount);
    if (!amount) return Alert.alert('Falta el monto', 'Escribe cuánto fue.');
    const m: Movement = { id: draft.id, type: 'mov', kind: draft.kind, amount, who: draft.who.trim(), category: draft.category, account: draft.account, at: draft.at };
    useChat.getState().saveMoney(m);
    setDraft(null);
  };
  const remove = (m: Movement) =>
    Alert.alert('¿Borrar el movimiento?', `${pesos(m.amount)}${m.who ? ` en ${m.who}` : ''}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => useChat.getState().removeMoney(m.id) },
    ]);
  const saveLimit = () => {
    if (!limit) return;
    const id = `presupuesto:${limit.category}`;
    const amount = digits(limit.amount);
    if (amount) useChat.getState().saveMoney({ id, type: 'presupuesto', category: limit.category, amount });
    else useChat.getState().removeMoney(id);
    setLimit(null);
  };

  const ask = async () => {
    if (thinking) return;
    if (!sum.spent && !sum.income) return Alert.alert('Sin datos', 'Anota o importa movimientos de este mes primero.');
    setThinking(true);
    setAdvice('');
    const control = new AbortController();
    stop.current = control;
    try {
      const raw = await longAnswer(advicePrompt(records, month, label), { maxChars: 1500, signal: control.signal, onText: (t) => setAdvice(cleanArtifact(t)) });
      // Los datos de dinero no salen del teléfono: solo con un modelo local.
      if (raw === null) throw new Error('Los consejos los da el modelo del teléfono: elige uno local en el selector del chat.');
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setThinking(false);
    }
  };

  if (draft) {
    return (
      <Screen>
        <BackHeader title="Movimiento" subtitle={day(draft.at)} />
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['gasto', 'ingreso'] as MoneyKind[]).map((k) => (
              <Chip key={k} label={`${draft.kind === k ? '● ' : ''}${k === 'gasto' ? 'Gasto' : 'Ingreso'}`} soft={draft.kind !== k} onPress={() => setDraft({ ...draft, kind: k, category: categorize(draft.who, k, list) })} />
            ))}
          </View>
          <TextInput value={draft.amount} onChangeText={(amount) => setDraft({ ...draft, amount })} keyboardType="number-pad" placeholder="Monto en pesos" accessibilityLabel="Monto" placeholderTextColor={pal.muted} style={[input, { fontSize: 24 }]} />
          <TextInput value={draft.who} onChangeText={(who) => setDraft({ ...draft, who })} placeholder="Comercio o persona" accessibilityLabel="Comercio o persona" placeholderTextColor={pal.muted} style={input} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {CATEGORIES[draft.kind].map((c) => (
              <Chip key={c.id} label={`${c.emoji} ${c.id}`} soft={draft.category !== c.id} onPress={() => setDraft({ ...draft, category: c.id })} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill primary label="Guardar" onPress={save} />
            <Pill label="Cancelar" onPress={() => setDraft(null)} />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="Finanzas" subtitle="Cifrado en tu teléfono" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised fire style={{ borderRadius: 26, padding: 18, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Chip label="‹" soft onPress={() => (setBack((n) => n + 1), setAdvice(''))} />
            <T weight="semibold">{label}</T>
            <Chip label="›" soft onPress={back ? () => (setBack((n) => n - 1), setAdvice('')) : undefined} />
          </View>
          <T size={12} tone="muted">Gastado</T>
          <T weight="semibold" size={34}>{pesos(sum.spent)}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={13} tone="muted">{`Ingresado ${pesos(sum.income)}`}</T>
            <T size={13} weight="semibold">{`Queda ${pesos(sum.income - sum.spent)}`}</T>
          </View>
        </Glass>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill primary label="Anotar" icon="plus" onPress={() => setDraft(blank())} />
          <Pill label="Pegar correo" onPress={() => setPaste(paste === null ? '' : null)} />
          {Platform.OS === 'android' ? <Pill label="Importar correos" onPress={() => void importFiles()} /> : null}
        </View>
        {paste !== null ? (
          <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
            <TextInput value={paste} onChangeText={setPaste} multiline placeholder="Pega aquí el aviso del banco" accessibilityLabel="Texto del correo del banco" placeholderTextColor={pal.muted} style={[input, { minHeight: 110, textAlignVertical: 'top' }]} />
            <View style={{ flexDirection: 'row' }}>
              <Pill small primary label="Leer" onPress={() => fromMail(paste)} />
            </View>
          </Glass>
        ) : null}

        {warnings.length ? (
          <Glass style={{ borderRadius: 20, padding: 14, gap: 8 }}>
            <T weight="semibold">Avisos</T>
            {warnings.map((w) => (
              <T key={w} size={13}>{w}</T>
            ))}
          </Glass>
        ) : null}

        {sum.byCategory.length ? (
          <>
            <SectionLabel>En qué se va</SectionLabel>
            <Group>
              {sum.byCategory.map(([category, spent], i) => {
                const budget = budgets(records).find((b) => b.category === category)?.amount;
                return (
                  <Item
                    key={category}
                    first={i === 0}
                    icon="spark"
                    tile={<Tile3D emoji={emojiFor(category)} size={36} />}
                    title={`${category} · ${pesos(spent)}`}
                    subtitle={budget ? `Presupuesto ${pesos(budget)}` : 'Toca para ponerle un tope'}
                    onPress={() => setLimit({ category, amount: budget ? String(budget) : '' })}
                  >
                    <ProgressBar value={Math.min(1, spent / (budget ?? sum.spent))} />
                  </Item>
                );
              })}
            </Group>
          </>
        ) : null}
        {limit ? (
          <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
            <T weight="semibold">{`Tope mensual de ${limit.category}`}</T>
            <TextInput value={limit.amount} onChangeText={(amount) => setLimit({ ...limit, amount })} keyboardType="number-pad" placeholder="Vacío para quitarlo" accessibilityLabel="Tope mensual" placeholderTextColor={pal.muted} style={input} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small primary label="Guardar" onPress={saveLimit} />
              <Pill small label="Cancelar" onPress={() => setLimit(null)} />
            </View>
          </Glass>
        ) : null}

        <SectionLabel>Asesor</SectionLabel>
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
          {advice ? <Markdown text={advice} /> : <T size={13} tone="muted">El modelo del teléfono mira los totales del mes y te da consejos. Puede equivocarse con los números.</T>}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            {thinking ? (
              <>
                <ActivityIndicator />
                <Pill small label="Detener" onPress={() => stop.current?.abort()} />
              </>
            ) : (
              <Pill small primary label="Pedir consejos" icon="spark" onPress={() => void ask()} />
            )}
          </View>
        </Glass>

        <BankSources />

        <SectionLabel>Movimientos</SectionLabel>
        {shown.length ? (
          <Group>
            {shown.map((m, i) => (
              <Item
                key={m.id}
                first={i === 0}
                icon="note"
                tile={<Tile3D emoji={emojiFor(m.category)} size={36} />}
                title={m.who || m.category}
                subtitle={`${day(m.at)} · ${m.category}`}
                end={<T weight="semibold" size={14}>{`${m.kind === 'gasto' ? '−' : '+'}${pesos(m.amount)}`}</T>}
                onPress={() => setDraft({ ...m, amount: String(m.amount) })}
                onLongPress={() => remove(m)}
              />
            ))}
          </Group>
        ) : (
          <T size={13} tone="muted">Nada este mes. En tu app de correo puedes abrir el aviso del banco, seleccionar el texto y compartirlo con PyroHorns.</T>
        )}
      </ScrollView>
    </Screen>
  );
}
