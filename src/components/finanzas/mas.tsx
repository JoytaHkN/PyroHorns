/** «Más» de Finanzas: presupuestos, correos del banco, asesor y ajustes. */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxRun } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { BankSources } from '@/components/bank-sources';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, ProgressBar } from '@/components/list';
import { AnilloMeta } from '@/components/meta-viva';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { amountOf } from '@/lib/calc';
import { accountForNotice, planCardPayment } from '@/lib/cuentas';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { lastText } from '@/lib/finanzas-auto';
import { agentCommand, chatOrder, claudeOrder, extractJson, periodText, type Agent } from '@/lib/finanzas-import';
import { claimFetch, clearWorkspace, importMovements, importWorkspace, releaseFetch } from '@/lib/finanzas-sync';
import { advicePrompt, budgets, categorize, emojiFor, movements, parseBankMail, parsePayment, pesos, summarizeRange } from '@/lib/finanzas';
import { savePayment } from '@/lib/pago-tarjeta';
import { errorSummary } from '@/lib/log';
import { pickDocuments } from '@/lib/pick';
import { uid, useChat } from '@/store/chat';
import { payMonth } from '@/lib/resumen';
import { keepWorking } from '@/lib/background';
import { useSettings } from '@/store/settings';
import { useFinanzas } from '@/store/finanzas';
import { Ajustes } from './ajustes';
import { Automatica } from './auto';
import { Avisos } from './avisos';
import { Respaldo } from './respaldo';
import type { Go } from './tipos';
import { AmountField, Fold, TextField } from './ui';
import { Spinner } from '@/components/spinner';

export function Mas({ go, mail }: { go: Go; mail?: string | undefined }) {
  const records = useChat((s) => s.money);
  const hide = useFinanzas((s) => s.hide);
  const [paste, setPaste] = useState<string | null>(null);
  const [limit, setLimit] = useState<{ category: string; amount: string } | null>(null);
  const [advice, setAdvice] = useState('');
  const [thinking, setThinking] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const payDay = useFinanzas((f) => f.payDay);
  const fetchSpan = useFinanzas((f) => f.fetchSpan);
  const period = payMonth(new Date(), payDay);
  /** Qué períodos busca «Obtener»: según lo elegido, el actual (hasta hoy), el anterior o los dos juntos. */
  const fetchText = () => {
    const prev = payMonth(new Date(period.from - 86_400_000), payDay);
    const today = Date.now();
    if (fetchSpan === 'anterior') return periodText(prev.from, prev.to);
    if (fetchSpan === 'ambos') return periodText(prev.from, Math.min(period.to, today));
    return periodText(period.from, Math.min(period.to, today));
  };
  const list = movements(records);
  const sum = summarizeRange(records, period.from, period.to);
  useEffect(() => () => stop.current?.abort(), []);

  const fromMail = (text: string) => {
    // El pago de la tarjeta de crédito no es un gasto: se revisa como una transferencia de la cuenta de origen a la tarjeta.
    const payment = parsePayment(text);
    if (payment) {
      setPaste(null);
      const plan = planCardPayment(records, payment, payment.at ?? Date.now(), uid());
      if (plan.action === 'repeat') return Alert.alert('Ya estaba anotado', 'Ese pago de la tarjeta ya está en tu historial.');
      return go({ t: 'transfer', initial: plan.transfer });
    }
    const parsed = parseBankMail(text);
    if (!parsed) return Alert.alert('No encontré un monto', 'Pega el texto completo del aviso del banco, o anótalo a mano.');
    setPaste(null);
    const account = accountForNotice(records, parsed.account, parsed.cards, parsed.creditCard);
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
        const text = await new File(doc.uri).text();
        const payment = parsePayment(text);
        if (payment) {
          // Pago de la tarjeta: una transferencia a la tarjeta, no un gasto.
          if (savePayment(payment, payment.at ?? (doc.modified || Date.now())).action === 'add') added++;
          else repeated++;
          continue;
        }
        const parsed = parseBankMail(text);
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
        const account = accountForNotice(now, parsed.account, parsed.cards, parsed.creditCard);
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
    const { added, repeated, skipped } = importMovements(text);
    Alert.alert('Desde Claude', `«${name}»: ${added} movimientos nuevos${repeated ? `, ${repeated} ya estaban` : ''}${skipped ? `, ${skipped} filas sin entender (falta fecha, tipo o monto)` : ''}. Revísalos en el historial.`);
  };
  const [agentBusy, setAgentBusy] = useState<Agent | null>(null);
  /** Un toque: Claude Code o Codex, dentro del Linux de la app, leen los correos y dejan el archivo; después se importa solo. */
  const runAgent = async (agent: Agent) => {
    if (agentBusy) return;
    if (!claimFetch()) return Alert.alert('Ya se están buscando', 'La actualización automática de tus finanzas está en marcha; espera a que termine y vuelve a tocar.');
    setAgentBusy(agent);
    const done = keepWorking('Buscando tus movimientos…');
    try {
      const share = useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
      clearWorkspace();
      const out = await linuxRun(agentCommand(agent, fetchText()), share, 900);
      if (out.includes('FALTA')) return Alert.alert(agent === 'claude' ? 'Falta Claude Code' : 'Falta Codex', 'Instálalo y entra a tu cuenta en Perfil → Inicio de sesión, y vuelve a probar.');
      const before = movements(useChat.getState().money).length;
      fromWorkspace(true);
      if (movements(useChat.getState().money).length === before) Alert.alert('No llegaron movimientos', `Esto contestó ${agent === 'claude' ? 'Claude' : 'Codex'}:\n\n${out.split('\n').slice(-12).join('\n').slice(-700)}`);
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      releaseFetch();
      done();
      setAgentBusy(null);
    }
  };
  /** Lo que contestó ChatGPT, Gemini o cualquier chat, copiado: se saca el JSON y se importa. */
  const fromClipboard = async () => {
    const text = await Clipboard.getStringAsync();
    const json = extractJson(text);
    if (!json) return Alert.alert('No encontré la lista', 'Copia la respuesta completa del chat (la que trae los corchetes [ ] con los movimientos) y vuelve a tocar.');
    importText(json, 'portapapeles');
  };
  const fromWorkspace = (quiet = false) => {
    try {
      const got = importWorkspace();
      if (!got) return quiet ? undefined : Alert.alert('No hay archivo', 'Claude aún no escribió /workspace/finanzas/movimientos.json. Copia la orden, pégala en Claude (terminal) y vuelve.');
      Alert.alert('Desde Claude', `${got.added} movimientos nuevos${got.repeated ? `, ${got.repeated} ya estaban` : ''}${got.skipped ? `, ${got.skipped} filas sin entender` : ''}. Revísalos en el historial.`);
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
      const label = period.label;
      const raw = await longAnswer(advicePrompt(records, period, label), { maxChars: 1500, signal: control.signal, onText: (t) => setAdvice(cleanArtifact(t)) });
      // Los datos de dinero no salen del teléfono: solo con un modelo local.
      if (raw === null) throw new Error('Los consejos los da el modelo del teléfono: elige uno local en el selector del chat.');
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setThinking(false);
    }
  };

  const auto = useFinanzas((f) => f.autoFetch);
  const log = useFinanzas((f) => f.fetchLog);
  return (
    <View style={{ gap: 10 }}>
      <Fold emoji="🔄" title="Actualización automática" summary={auto === 'off' ? 'Apagada' : `${lastText(log, Date.now()) || 'Al abrir la app'} · con ${auto === 'claude' ? 'Claude Code' : 'Codex'}`}>
        <Automatica />
      </Fold>
      <Fold emoji="🎯" title="Presupuestos de este mes" summary={sum.byCategory.length ? `${sum.byCategory.length} categorías con gasto` : 'Aún sin gastos este mes'}>
      {sum.byCategory.length ? (
        <Group>
          {sum.byCategory.map(([category, spent], i) => {
            const budget = budgets(records).find((b) => b.category === category)?.amount;
            return (
              <Item key={category} first={i === 0} icon="spark" tile={<Tile3D emoji={emojiFor(category)} size={36} />} title={`${category} · ${hide ? '••••' : pesos(spent)}`} subtitle={budget ? `Presupuesto ${pesos(budget)}` : 'Toca para ponerle un tope'} end={budget ? <AnilloMeta limite percent={(100 * spent) / budget} size={46} stroke={5} label={`${Math.round((100 * spent) / budget)}%`} /> : undefined} onPress={() => setLimit({ category, amount: budget ? String(budget) : '' })}>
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

      </Fold>
      <Fold emoji="✉️" title="Correos del banco" summary="Pegar un correo, importar archivos y que entren solos">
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

      </Fold>
      <Fold emoji="⚡" title="Obtener a mano" summary="Claude, Codex, ChatGPT o Gemini (un toque o con la orden copiada)">
      <T size={12} tone="muted">Claude Code (o Codex) lee tus avisos del banco a través de su conector en la nube y escribe un archivo en el espacio de trabajo; aquí lo importa sin repetir lo que ya anotaste. Los correos pasan por los servidores de Claude para entenderlos.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Pill small primary label={agentBusy === 'claude' ? 'Claude trabajando…' : '⚡ Obtener con Claude'} onPress={() => void runAgent('claude')} />
        <Pill small primary label={agentBusy === 'codex' ? 'Codex trabajando…' : '⚡ Obtener con Codex'} onPress={() => void runAgent('codex')} />
        {agentBusy ? <Spinner /> : null}
      </View>
      <T size={11} tone="muted">«Obtener» lo hace todo con un toque (tarda unos minutos): el agente lee tus correos con su conector, deja el archivo y se importa solo. Necesita haber entrado a tu cuenta una vez en la terminal.</T>
      <T size={12} tone="muted">Con la aplicación de ChatGPT o Gemini (con su acceso a Gmail): copia la orden, pégala allá, copia la respuesta y toca «Importar la respuesta copiada».</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill small label="Copiar la orden para ChatGPT o Gemini" onPress={() => (void Clipboard.setStringAsync(chatOrder(fetchText())), Alert.alert('Copiada', 'Pégala en ChatGPT o Gemini. Cuando conteste, copia su respuesta y vuelve aquí.'))} />
        <Pill small label="Importar la respuesta copiada" onPress={() => void fromClipboard()} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill small label="Copiar la orden para Claude" onPress={() => (void Clipboard.setStringAsync(claudeOrder(fetchText())), Alert.alert('Copiada', 'Abre la terminal, escribe «claude», pega la orden y pulsa Intro. Cuando termine, vuelve aquí.'))} />
        <Pill small primary label="Importar lo que escribió" onPress={() => fromWorkspace()} />
        <Pill small label="Elegir un archivo" onPress={() => void fromFile()} />
      </View>

      </Fold>
      <Fold emoji="💡" title="Asesor" summary="Consejos del modelo del teléfono sobre tu mes">
      <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
        {advice ? <Markdown text={advice} /> : <T size={13} tone="muted">El modelo del teléfono mira los totales del mes y te da consejos. Puede equivocarse con los números.</T>}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          {thinking ? (
            <>
              <Spinner />
              <Pill small label="Detener" onPress={() => stop.current?.abort()} />
            </>
          ) : (
            <Pill small primary label="Pedir consejos" icon="spark" onPress={() => void ask()} />
          )}
        </View>
      </Glass>

      </Fold>
      <Fold emoji="⚙️" title="Ajustes" summary="Mi mes, inicio y gráfico, vibración">
        <Ajustes />
      </Fold>
      <Fold emoji="🔔" title="Avisos" summary="Anotar, revisar saldos y vencimientos">
        <Avisos />
      </Fold>
      <Fold emoji="💾" title="Tus datos" summary="Respaldo, restaurar y exportar">
        <Respaldo />
      </Fold>
      <Fold emoji="🙈" title="Privacidad" summary={hide ? 'Saldos ocultos' : 'Saldos visibles'}>
      <View style={{ flexDirection: 'row' }}>
        <Chip label={hide ? '🙈 Saldos ocultos: tocar para mostrar' : '👁 Ocultar saldos y totales'} soft={!hide} onPress={() => useFinanzas.getState().setHide(!hide)} />
      </View>
      </Fold>
    </View>
  );
}
