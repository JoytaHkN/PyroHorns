/** «Más» de Finanzas: presupuestos, correos del banco, asesor y ajustes. */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { Directory, File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { BankSources } from '@/components/bank-sources';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { amountOf } from '@/lib/calc';
import { accountFor } from '@/lib/cuentas';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { CLAUDE_ORDER, dedupe, parseIncoming } from '@/lib/finanzas-import';
import { advicePrompt, budgets, categorize, emojiFor, movements, parseBankMail, pesos, summarize } from '@/lib/finanzas';
import { errorSummary } from '@/lib/log';
import { pickDocuments } from '@/lib/pick';
import { uid, useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { Ajustes } from './ajustes';
import { Avisos } from './avisos';
import { Respaldo } from './respaldo';
import type { Go } from './tipos';
import { AmountField, TextField } from './ui';

export function Mas({ go, mail }: { go: Go; mail?: string | undefined }) {
  const records = useChat((s) => s.money);
  const hide = useFinanzas((s) => s.hide);
  const [paste, setPaste] = useState<string | null>(null);
  const [limit, setLimit] = useState<{ category: string; amount: string } | null>(null);
  const [advice, setAdvice] = useState('');
  const [thinking, setThinking] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const list = movements(records);
  const sum = summarize(list, month);
  useEffect(() => () => stop.current?.abort(), []);

  const fromMail = (text: string) => {
    const parsed = parseBankMail(text);
    if (!parsed) return Alert.alert('No encontré un monto', 'Pega el texto completo del aviso del banco, o anótalo a mano.');
    setPaste(null);
    const account = accountFor(records, parsed.account);
    go({ t: 'mov', initial: { kind: parsed.kind, amount: parsed.amount, who: parsed.who, account: parsed.account, category: categorize(parsed.who, parsed.kind, list), at: parsed.at ?? Date.now(), ...(account ? { accountId: account.id } : {}) } });
  };
  // Un correo compartido desde la app de correo llega con su texto.
  useEffect(() => {
    if (mail) fromMail(mail);
  }, [mail]); // eslint-disable-line react-hooks/exhaustive-deps

  const importFiles = async () => {
    try {
      const picked = await pickDocuments({ multiple: true });
      if (!picked.length) return;
      let added = 0;
      let repeated = 0;
      const unread: string[] = [];
      for (const doc of picked) {
        const parsed = parseBankMail(await new File(doc.uri).text());
        if (!parsed) {
          unread.push(doc.name);
          continue;
        }
        const at = parsed.at ?? (doc.modified || Date.now());
        const now = useChat.getState().money;
        if (movements(now).some((m) => m.amount === parsed.amount && m.who === parsed.who && Math.abs(m.at - at) < 60_000)) {
          repeated++;
          continue;
        }
        const account = accountFor(now, parsed.account);
        useChat.getState().saveMoney({ id: uid(), type: 'mov', kind: parsed.kind, amount: parsed.amount, who: parsed.who, account: parsed.account, ...(account ? { accountId: account.id } : {}), category: categorize(parsed.who, parsed.kind, movements(now)), at });
        added++;
      }
      Alert.alert('Correos', [`${added} movimientos nuevos${repeated ? `, ${repeated} ya estaban` : ''}. Revísalos en el historial.`, ...(unread.length ? [`Sin monto: ${unread.slice(0, 5).join(', ')}`] : [])].join('\n'));
    } catch (e) {
      Alert.alert('No se pudo leer', e instanceof Error ? e.message : errorSummary(e));
    }
  };

  /** Mete lo que escribió Claude (o cualquiera) en un archivo: JSON o CSV, sin repetir lo que ya está. */
  const importText = (text: string, name: string) => {
    const now = useChat.getState().money;
    const { items, skipped } = parseIncoming(text, movements(now));
    const { fresh, repeated } = dedupe(items, movements(now));
    for (const it of fresh) {
      const account = accountFor(now, it.account);
      useChat.getState().saveMoney({ id: uid(), type: 'mov', kind: it.kind, amount: it.amount, who: it.who, account: it.account, ...(account ? { accountId: account.id } : {}), category: it.category, at: it.at });
    }
    Alert.alert('Desde Claude', `«${name}»: ${fresh.length} movimientos nuevos${repeated ? `, ${repeated} ya estaban` : ''}${skipped ? `, ${skipped} filas sin entender (falta fecha, tipo o monto)` : ''}. Revísalos en el historial.`);
  };
  const fromWorkspace = () => {
    try {
      const folder = new Directory(`file://${linuxState('debian').workspace}/finanzas`);
      const files = folder.exists ? folder.list().filter((f): f is File => f instanceof File && /\.(json|csv)$/i.test(f.name)) : [];
      if (!files.length) return Alert.alert('No hay archivo', 'Claude aún no escribió /workspace/finanzas/movimientos.json. Copia la orden, pégala en Claude (terminal) y vuelve.');
      for (const f of files) importText(f.textSync(), f.name);
    } catch (e) {
      Alert.alert('No se pudo leer', e instanceof Error ? e.message : errorSummary(e));
    }
  };
  const fromFile = async () => {
    try {
      const [doc] = await pickDocuments({ types: ['application/json', 'text/csv', 'text/plain', '*/*'] });
      if (doc) importText(await new File(doc.uri).text(), doc.name);
    } catch (e) {
      Alert.alert('No se pudo leer', e instanceof Error ? e.message : errorSummary(e));
    }
  };

  const saveLimit = () => {
    if (!limit) return;
    const id = `presupuesto:${limit.category}`;
    const amount = amountOf(limit.amount);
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
      const label = month.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
      const raw = await longAnswer(advicePrompt(records, month, label), { maxChars: 1500, signal: control.signal, onText: (t) => setAdvice(cleanArtifact(t)) });
      // Los datos de dinero no salen del teléfono: solo con un modelo local.
      if (raw === null) throw new Error('Los consejos los da el modelo del teléfono: elige uno local en el selector del chat.');
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setThinking(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <SectionLabel>Presupuestos de este mes</SectionLabel>
      {sum.byCategory.length ? (
        <Group>
          {sum.byCategory.map(([category, spent], i) => {
            const budget = budgets(records).find((b) => b.category === category)?.amount;
            return (
              <Item key={category} first={i === 0} icon="spark" tile={<Tile3D emoji={emojiFor(category)} size={36} />} title={`${category} · ${hide ? '••••' : pesos(spent)}`} subtitle={budget ? `Presupuesto ${pesos(budget)}` : 'Toca para ponerle un tope'} onPress={() => setLimit({ category, amount: budget ? String(budget) : '' })}>
                <ProgressBar value={Math.min(1, spent / (budget ?? Math.max(1, sum.spent)))} />
              </Item>
            );
          })}
        </Group>
      ) : (
        <T size={13} tone="muted">Cuando anotes gastos este mes, podrás ponerle un tope a cada categoría.</T>
      )}
      {limit ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <T weight="semibold">{`Tope mensual de ${limit.category}`}</T>
          <AmountField value={limit.amount} onChange={(amount) => setLimit({ ...limit, amount })} placeholder="Vacío para quitarlo" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill small primary label="Guardar" onPress={saveLimit} />
            <Pill small label="Cancelar" onPress={() => setLimit(null)} />
          </View>
        </Glass>
      ) : null}

      <SectionLabel>Correos del banco</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill label="Pegar correo" onPress={() => setPaste(paste === null ? '' : null)} />
        {Platform.OS === 'android' ? <Pill label="Importar correos" onPress={() => void importFiles()} /> : null}
      </View>
      {paste !== null ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextField value={paste} onChange={setPaste} multiline placeholder="Pega aquí el aviso del banco" label="Texto del correo" />
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label="Leer" onPress={() => fromMail(paste)} />
          </View>
        </Glass>
      ) : null}
      <BankSources />

      <SectionLabel>Desde Claude o la terminal</SectionLabel>
      <T size={12} tone="muted">Claude Code, con su conector de correo, lee tus avisos del banco y escribe un archivo en el espacio de trabajo; aquí lo importas, sin repetir lo que ya anotaste. Funciona con cualquier correo (también Outlook).</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill small label="Copiar la orden para Claude" onPress={() => (void Clipboard.setStringAsync(CLAUDE_ORDER), Alert.alert('Copiada', 'Abre la terminal, escribe «claude», pega la orden y pulsa Intro. Cuando termine, vuelve aquí.'))} />
        <Pill small primary label="Importar lo que escribió" onPress={fromWorkspace} />
        <Pill small label="Elegir un archivo" onPress={() => void fromFile()} />
      </View>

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

      <SectionLabel>Privacidad</SectionLabel>
      <View style={{ flexDirection: 'row' }}>
        <Chip label={hide ? '🙈 Saldos ocultos: tocar para mostrar' : '👁 Ocultar saldos y totales'} soft={!hide} onPress={() => useFinanzas.getState().setHide(!hide)} />
      </View>
      <Ajustes />
      <Avisos />
      <Respaldo />
    </View>
  );
}
