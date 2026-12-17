import { filterObscuredTouches, hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { makeDirectoryAsync as legacyMkdir, copyAsync as legacyCopy } from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Image, Keyboard, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { endWait, startWait } from '@/lib/quota-wait';
import { QuotaCard } from '@/components/quota-card';
import { tapFeedback } from '@/lib/haptic';
import { useFollow } from '@/lib/use-follow';
import { ChatSearchBar } from '@/components/chat-search';
import { Chips } from '@/components/chips';
import { Chip } from '@/components/premium';
import { Ring } from '@/components/ring';
import { PanelRow, SidePanel } from '@/components/side-panel';
import { UsageSheet } from '@/components/usage-sheet';
import { RESUME_MESSAGE, current, thousands } from '@/lib/claude-usage';
import { GRAPHIFY_COMMAND, graphifyInstallScript } from '@/lib/graphify';
import { runJob } from '@/lib/linux-job';
import { scriptsOf } from '@/lib/project-actions';
import { GH_ACTIONS, ghScript, publishScript } from '@/lib/projects';
import { useClaude } from '@/store/claude';
import { QueueList } from '@/components/queue-list';
import { Glass } from '@/components/glass';
import { Sheet } from '@/components/sheet';
import { ColorTile, Icon, Tile3D } from '@/components/icons';
import { Markdown } from '@/components/markdown';
import { Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { AgentItem } from '@/lib/agent-chat';
import { findMatches, stepMatch } from '@/lib/chat-search';
import { AGENTS_CLI } from '@/data/agent-clis';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { type WorkshopAgent } from '@/store/agent';
import { asksForPreview } from '@/lib/preview-ask';
import { listen, stopMic } from '@/lib/voice/listen';
import { voiceModelInstalled } from '@/lib/voice/model';
import { cleanTranscript } from '@/lib/voice/text';
import { ATTACH_DIR, attachName, hostPath, withAttachments } from '@/lib/attachments';
import { pickDocuments } from '@/lib/pick';
import { probePorts, previewUrl } from '@/lib/preview';
import { ACCESS, EFFORTS, MODELS, claudeCommand, sessionName } from '@/lib/workshop';
import { cliCommand } from '@/data/agent-clis';
import { usePreview } from '@/store/preview';
import { AGENT_NAME, useAgent } from '@/store/agent';
import { dueNext, useQueue } from '@/store/queue';
import { useSettings } from '@/store/settings';
import { sessionOf, useLocalAgents } from '@/store/local-agents';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';
import { useTheme } from '@/theme/use-palette';
import { speakText, stopSpeaking } from '@/lib/voice/speak';

const STATUS = { running: 'En curso…', ask: 'Espera tu permiso', done: 'Hecho', error: 'Falló', denied: 'No permitido' };

const imageAttachment = (name: string) => /\.(?:avif|gif|jpe?g|png|webp)$/i.test(name);

function Button({ label, onPress, strong, name }: { label: string; onPress: () => void; strong?: boolean; name?: string }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={name ?? label} style={{ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 7, backgroundColor: strong ? pal.ink : pal.surface2 }}>
      <T size={13} weight="semibold" style={strong ? { color: pal.bg } : undefined}>{label}</T>
    </Pressable>
  );
}

/** Botón redondo junto al cuadro de escribir (enviar, dejar en la lista o detener). */
function Round({ label, name, onPress, dim }: { label: string; name: string; onPress: () => void; dim?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={name} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.ink, opacity: dim ? 0.45 : 1 }}>
      <T size={20} weight="bold" style={{ color: pal.bg }}>{label}</T>
    </Pressable>
  );
}

/** Razonamiento del agente: plegado por defecto; al tocar se despliega. */
function ThinkingBlock({ text }: { text: string }) {
  const pal = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`Razonamiento. Toca para ${open ? 'ocultar' : 'ver'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
      >
        <T size={13} tone="muted">{`✦ Razonó · ${open ? 'ocultar' : 'ver'}`}</T>
      </Pressable>
      {open ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: pal.line, paddingLeft: 10 }}>
          <T size={12} tone="muted" selectable style={{ lineHeight: 18 }}>{text}</T>
        </View>
      ) : null}
    </View>
  );
}

/** Una respuesta del modelo: se puede seleccionar parte de cada párrafo, copiar todo o abrir el texto entero para elegir un trozo. */
function Answer({ text }: { text: string }) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);
  const [picking, setPicking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const copy = () => {
    void Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <View style={{ gap: 2 }}>
      <Markdown text={text} selectable />
      <View style={{ flexDirection: 'row', gap: 14, paddingVertical: 2 }}>
        <Pressable
          onPress={() => {
            if (speaking) {
              stopSpeaking();
              setSpeaking(false);
            } else {
              speakText(text);
              setSpeaking(true);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={speaking ? 'Detener lectura' : 'Escuchar respuesta'}
          hitSlop={8}
        >
          <T size={12} tone="muted">{speaking ? '■ Detener' : '🔊 Escuchar'}</T>
        </Pressable>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel="Copiar la respuesta completa" hitSlop={8}>
          <T size={12} tone="muted">{copied ? '✓ Copiado' : '📋 Copiar respuesta completa'}</T>
        </Pressable>
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Seleccionar texto de la respuesta" hitSlop={8}>
          <T size={12} tone="muted">✂ Seleccionar</T>
        </Pressable>
      </View>
      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)} transparent={false}>
        <View style={{ flex: 1, backgroundColor: pal.bg, paddingTop: insets.top + 8, paddingBottom: Math.max(12, insets.bottom) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 8 }}>
            <T weight="semibold" style={{ flex: 1 }}>Mantén pulsado para elegir un trozo</T>
            <Button label={copied ? '✓ Copiado' : 'Copiar respuesta completa'} onPress={copy} />
            <Button label="Cerrar" strong onPress={() => setPicking(false)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <T selectable size={15} style={{ lineHeight: 23 }}>{text}</T>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function Row({ item, path }: { item: AgentItem; path: string }) {
  const pal = usePalette();
  const answer = useAgent((s) => s.answer);
  const [all, setAll] = useState(false);
  const [details, setDetails] = useState(false);
  if (item.kind === 'user')
    return (
      <Glass fire style={{ alignSelf: 'flex-end', maxWidth: '90%', borderRadius: 16, padding: 10 }}>
        <T selectable>{item.text}</T>
      </Glass>
    );
  if (item.kind === 'text') return <Answer text={item.text} />;
  if (item.kind === 'thinking') return <ThinkingBlock text={item.text} />;
  if (item.kind === 'note') return <T size={13} tone="muted" selectable>{item.text}</T>;
  return (
    <Glass style={{ borderRadius: 14, padding: 10, gap: 6 }}>
      <Pressable onPress={() => setDetails((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: details }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T size={13} weight="semibold" style={{ flex: 1 }}>{`${item.name === 'Task' || item.name === 'Agent' ? '🤖 Subagente' : item.name} · ${STATUS[item.status]}`}</T>
        <T size={12} tone="muted">{details ? '⌃' : '›'}</T>
      </Pressable>
      {item.status !== 'done' || details ? <T size={12} weight="mono" selectable numberOfLines={item.status === 'ask' ? 14 : details ? 8 : 2}>{item.detail}</T> : null}
      {item.steps?.length ? (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" accessibilityLabel="Ver los pasos del subagente" style={{ gap: 2, borderLeftWidth: 2, borderColor: pal.line, paddingLeft: 8 }}>
          {(all ? item.steps : item.steps.slice(-3)).map((step, i) => (
            <T key={i} size={11} tone="muted" numberOfLines={1}>{step}</T>
          ))}
          {item.steps.length > 3 ? <T size={11} weight="semibold">{all ? 'Ver menos' : `Ver los ${item.steps.length} pasos`}</T> : null}
        </Pressable>
      ) : null}
      {item.output && item.status !== 'ask' && details ? (
        <>
          <T size={12} tone="muted" numberOfLines={5} selectable style={{ color: pal.muted }}>{item.output}</T>
          <Pressable onPress={() => void Clipboard.setStringAsync(item.output ?? '')} accessibilityRole="button" accessibilityLabel="Copiar la salida" hitSlop={8} style={{ alignSelf: 'flex-end' }}>
            <T size={11} weight="semibold">Copiar salida</T>
          </Pressable>
        </>
      ) : null}
      {item.status === 'ask' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Permitir" strong onPress={() => (tapFeedback(), answer(path, item.id, true))} />
          <Button label="No" onPress={() => (tapFeedback(), answer(path, item.id, false))} />
        </View>
      ) : null}
      {item.output && item.status !== 'ask' && !details ? <T size={11} tone="muted">Toca para ver la salida</T> : null}
    </Glass>
  );
}

// Los tipos de la biblioteca son de React 18 y no encajan con los de React 19: se usa como un componente más.
const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown> & { ref?: Ref<{ reload: () => void }> }>;

/**
 * Vista previa del proyecto, dentro de la app. Si no hay nada encendido, lo enciende ella (instalando lo que falte); si Claude
 * ya dejó un servidor, usa ese.
 */
function Preview({ initial, path, share, onClose }: { initial: number[]; path: string; share: boolean; onClose: () => void }) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const [ports, setPorts] = useState<number[]>(initial);
  const [input, setInput] = useState(initial[0] ? String(initial[0]) : '');
  const [shown, setShown] = useState<string | null>(initial[0] ? previewUrl(String(initial[0])) : null);
  const [looking, setLooking] = useState(false);
  const web = useRef<{ reload: () => void }>(null);
  const own = usePreview((s) => s.byPath[path]);
  const look = () => {
    setLooking(true);
    void probePorts().then((p) => {
      setPorts(p);
      setLooking(false);
    });
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  useEffect(() => {
    look();
    if (!initial.length) void usePreview.getState().start(path, share);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (initial.length || !own?.url) return;
    setShown(own.url);
    setInput(own.url);
  }, [own?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (value: string) => {
    const url = previewUrl(value);
    setInput(value);
    if (url) setShown(url);
  };
  return (
    <View style={{ position: 'absolute', inset: 0, zIndex: 60, backgroundColor: pal.bg, paddingTop: insets.top } as object}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => go(input)}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Puerto o dirección (5173, localhost:3000)"
          placeholderTextColor={pal.muted}
          accessibilityLabel="Dirección de la vista previa"
          style={{ flex: 1, borderRadius: 14, backgroundColor: pal.surface, color: pal.text, fontFamily: fonts.ui, fontSize: 14, paddingHorizontal: 12, paddingVertical: 8 }}
        />
        <Button label="Ir" strong onPress={() => go(input)} />
        <Button label="↻" onPress={() => web.current?.reload()} />
        <Button label="Cerrar" onPress={onClose} />
      </View>
      {ports.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingBottom: 6 }}>
          <T size={11} tone="muted">{looking ? 'Buscando servidores…' : 'Otros servidores:'}</T>
          {ports.map((p) => <Button key={p} label={`:${p}`} onPress={() => go(String(p))} />)}
          <Button label="Buscar" onPress={look} />
        </View>
      ) : null}
      {shown ? (
        <WebView ref={web} source={{ uri: shown }} style={{ flex: 1 }} originWhitelist={['http://127.0.0.1*', 'http://localhost*']} javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} />
      ) : (
        <View style={{ padding: 16, gap: 12, alignItems: 'center' }}>
          {own?.status ? <ActivityIndicator color={pal.text} /> : null}
          <T tone="muted" style={{ textAlign: 'center' }}>{own?.status ?? own?.error ?? 'Preparando la vista previa…'}</T>
          {own?.error ? <Button label="Probar otra vez" strong onPress={() => void usePreview.getState().start(path, share)} /> : null}
        </View>
      )}
    </View>
  );
}

const AGENT_EMOJI: Record<WorkshopAgent, string> = { claude: '🟠', codex: '🟢', opencode: '🔵', agy: '🅰️', cloud: '☁️' };

/** Ideas para empezar (como la pantalla de inicio de and-code): tocar una la manda directo, sin tener que escribirla. */
const STARTERS = [
  { emoji: '🧩', text: 'Explica cómo está estructurado este proyecto' },
  { emoji: '🐞', text: 'Encuentra y corrige un error' },
  { emoji: '🧪', text: 'Escribe pruebas para el código que cambié' },
  { emoji: '📝', text: 'Revisa mis cambios sin confirmar' },
];

/** Pantalla de un cuadro vacío: de qué agente es, el nombre y 4 ideas para no partir de la nada. */
function Welcome({ agent, agentName, onPick }: { agent: WorkshopAgent; agentName: string; onPick: (text: string) => void }) {
  return (
    <View style={{ alignItems: 'center', paddingTop: 36, paddingHorizontal: 16, gap: 14 }}>
      <Tile3D emoji={AGENT_EMOJI[agent]} size={52} />
      <T size={19} weight="bold">¿En qué trabajamos?</T>
      <T size={13} tone="muted" style={{ textAlign: 'center' }}>{`Pregúntale a ${agentName} sobre el código, corrige un error o empieza algo nuevo.`}</T>
      <View style={{ width: '100%', gap: 8, marginTop: 4 }}>
        {STARTERS.map((s) => (
          <Pressable key={s.text} onPress={() => onPick(s.text)} accessibilityRole="button" accessibilityLabel={s.text}>
            <Glass style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 14 }}>
              <T size={17}>{s.emoji}</T>
              <T size={14} style={{ flex: 1 }}>{s.text}</T>
            </Glass>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Chat del Taller: Claude Code en un proyecto, separado de las conversaciones generales. */
export default function WorkshopChat() {
  const ring = useTheme().colors[1];
  const { path = '', name = '' } = useLocalSearchParams<{ path: string; name?: string }>();
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const chat = useAgent((s) => s.chats[path]);
  const { send, stop, reset, refresh } = useAgent.getState();
  const setOptions = useSettings((s) => s.setWorkshop);
  const options = useSettings((s) => s.workshop);
  const agent = options.agent ?? 'claude';
  const claudeResume = useSettings((s) => !!s.agentSessions[path]);
  const resumes = agent === 'claude' ? claudeResume : agent === 'agy' ? !!sessionOf('agy', `taller:${path}`) : agent === 'opencode' ? !!sessionOf('opencode', `taller:${path}`) : false;
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [text, setText] = useState('');
  const [attached, setAttached] = useState<{ uri: string; name: string }[]>([]);
  const [more, setMore] = useState(false);
  const [preview, setPreview] = useState<number[] | null>(null);
  const [offer, setOffer] = useState<number | null>(null);
  // La pestañita de vista previa solo aparece cuando el último mensaje la pidió, y se va al tocarla o cerrarla.
  const [previewDone, setPreviewDone] = useState<string | null>(null);
  const seen = useRef<number[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Lista de espera: lo que se escribe mientras trabaja sale solo, en orden, cuando queda libre.
  const queueKey = `taller:${path}`;
  const armed = useRef(false);
  const queued = useQueue((q) => (q.items[queueKey] ?? []).length);
  const [editing, setEditing] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [panel, setPanel] = useState(false);
  const closePanel = useCallback(() => setPanel(false), []);
  const [usage, setUsage] = useState(false);
  const limits = useClaude((s) => s.limits);
  const spent = useClaude((s) => s.spent[path]);
  const models = useClaude((s) => s.models);
  const theme = useTheme();
  const five = current(limits?.fiveHour, Date.now());
  const isClaude = agent === 'claude';
  const agentName = AGENT_NAME[agent];
  const consumption = spent && spent.turns > 0
    ? `${thousands(spent.read)} leídos · ${thousands(spent.written)} escritos · US$${spent.cost.toFixed(2).replace('.', ',')}`
    : 'Aún sin respuestas';
  const openCodeModels = useLocalAgents((s) => s.openCode);
  const agyModels = useLocalAgents((s) => s.agy);
  const codexModels = useLocalAgents((s) => s.codex);
  const loadCodexModels = useAgent((s) => s.codexModels);
  // Codex solo puede decir sus modelos con su servidor: se piden al abrir sus opciones.
  useEffect(() => {
    if (settingsOpen && agent === 'codex') loadCodexModels(share);
  }, [settingsOpen, agent, share, loadCodexModels]);
  const cloudProvider = CLOUD_COMPANIES.find((c) => c.id === (options.cloudProvider ?? ''));
  const modelChoices =
    agent === 'claude'
      ? [{ id: '', label: 'El de Claude Code' }, ...(models.length ? models.map((m) => ({ id: m.value, label: m.name })) : MODELS.map((m) => ({ id: m, label: m })))]
      : agent === 'agy'
        ? agyModels.map((m) => ({ id: m.id, label: m.name }))
        : agent === 'opencode'
          ? openCodeModels.map((m) => ({ id: m.id, label: m.name }))
          : agent === 'cloud'
            ? (cloudProvider?.models ?? []).map((m) => ({ id: m.apiModel, label: m.name }))
            : codexModels.map((m) => ({ id: m.id, label: m.name }));
  const chosenModel = modelChoices.find((m) => m.id === (options.model ?? ''))?.label;
  const paused = useClaude((s) => s.paused[path]);
  // Cambiar acceso, modelo o pensamiento: el proceso se reabre con lo nuevo (retoma la conversación) cuando no esté trabajando.
  const [restartAfter, setRestartAfter] = useState(false);
  const [rec, setRec] = useState<'idle' | 'listening' | 'transcribing'>('idle');
  const closePreview = useCallback(() => setPreview(null), []);
  const lastAsk = useMemo(() => {
    const last = [...(chat?.items ?? [])].reverse().find((i) => i.kind === 'user');
    return last && last.kind === 'user' && asksForPreview(last.text) ? last : null;
  }, [chat?.items]);
  const list = useRef<FlatList>(null);
  const follow = useFollow();
  const items = chat?.items ?? [];
  const itemText = (x: AgentItem) => (x.kind === 'tool' ? `${x.name} ${x.detail} ${x.output ?? ''}` : x.text);
  const matches = useMemo(() => (finding ? findMatches(items.map(itemText), query) : []), [finding, items, query]);
  const goTo = (n: number) => {
    setAt(n);
    const index = matches[n];
    if (index !== undefined) list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.3 });
  };
  const waiting = items.some((x) => x.kind === 'tool' && x.status === 'ask');
  // S15: con algo por aprobar, se ignoran los toques que lleguen con otra app tapando la pantalla.
  useEffect(() => {
    if (!waiting) return;
    filterObscuredTouches(true);
    return () => filterObscuredTouches(false);
  }, [waiting]);

  // Al terminar el agente: si levantó un servidor nuevo, se ofrece la vista previa.
  const busy = !!chat?.busy;
  useEffect(() => {
    if (busy) return;
    void probePorts().then((ports) => {
      const fresh = ports.find((p) => !seen.current.includes(p));
      seen.current = ports;
      if (fresh) setOffer(fresh);
    });
  }, [busy]);

  const change = (patch: Parameters<typeof setOptions>[0]) => {
    setOptions(patch);
    if (chat?.busy) setRestartAfter(true);
    else refresh(path);
  };
  useEffect(() => {
    if (restartAfter && !busy) {
      refresh(path);
      setRestartAfter(false);
    }
  }, [restartAfter, busy, path, refresh]);
  /** Cambia de agente en el mismo chat; el modelo se elige en las opciones de cada uno. */
  const pickAgent = (id: WorkshopAgent) => {
    // Cada agente tiene sus propios modelos: el que estaba elegido no vale en otro.
    change({ agent: id, model: undefined });
  };

  /** Dictado: un toque empieza, otro termina; lo dicho entra en el cuadro para revisarlo antes de enviar. */
  const dictate = () => {
    if (rec === 'listening') {
      setRec('transcribing');
      void stopMic();
      return;
    }
    if (rec !== 'idle') return;
    if (!voiceModelInstalled()) {
      Alert.alert('Voz sin instalar', 'Instálala en Menú → Ajustes → Voz y asistente (una vez).');
      return;
    }
    setRec('listening');
    listen()
      .then(({ raw }) => {
        const heard = cleanTranscript(raw);
        if (heard) setText((t) => (t.trim() ? `${t.trimEnd()} ${heard}` : heard));
        else Alert.alert('No te escuché', 'Prueba otra vez, más cerca del micrófono.');
      })
      .catch((e: unknown) => Alert.alert('No se pudo escuchar', e instanceof Error ? e.message : 'Inténtalo otra vez.'))
      .finally(() => setRec('idle'));
  };

  const attach = async (pick: () => Promise<{ uri: string; name: string }[]>) => {
    try {
      const files = await pick();
      if (files.length) setAttached((list) => [...list, ...files]);
    } catch (e) {
      Alert.alert('No se pudo adjuntar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };
  const takePhoto = () =>
    attach(async () => {
      const allowed = await ImagePicker.requestCameraPermissionsAsync();
      if (!allowed.granted) throw new Error('Sin permiso de cámara: actívalo en los ajustes del teléfono.');
      const shot = await ImagePicker.launchCameraAsync({ quality: 0.7 });
      return shot.canceled ? [] : shot.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `foto-${Date.now()}.jpg` }));
    });

  /** Galería del teléfono: se pueden elegir varias imágenes a la vez. */
  const pickGallery = () =>
    attach(async () => {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.9 });
      return picked.canceled ? [] : picked.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `imagen-${Date.now()}-${i}.jpg` }));
    });

  /** Copia los adjuntos al proyecto y devuelve sus nombres allí. */
  const store = async (): Promise<string[]> => {
    // Sin adjuntos no se crea nada: antes se intentaba crear la carpeta en cada mensaje y fallaba en proyectos sin permiso de escritura.
    if (!attached.length) return [];
    const root = hostPath(path, linuxState('debian').workspace);
    const dir = `file://${root}/${ATTACH_DIR}`;
    await legacyMkdir(dir, { intermediates: true });
    return Promise.all(attached.map(async (a, i) => {
      const name = attachName(a.name, Date.now() + i);
      await legacyCopy({ from: a.uri, to: `${dir}/${name}` });
      return name;
    }));
  };

  useEffect(() => {
    const next = dueNext(queueKey, busy, armed);
    if (next) send(path, next.text, share);
    const t = armed.current ? setTimeout(() => (armed.current = false), 4000) : undefined;
    return () => t && clearTimeout(t);
  }, [busy, queued]); // eslint-disable-line react-hooks/exhaustive-deps

  const queue_resume = () => useQueue.getState().pause(queueKey, false);
  /** Para las ideas de la pantalla de bienvenida: un chat vacío nunca está ocupado ni tiene adjuntos pendientes. */
  const quickSend = (message: string) => {
    follow.resume();
    tapFeedback();
    queue_resume();
    send(path, message, share);
  };
  const submit = async () => {
    follow.resume();
    if ((!text.trim() && !attached.length) || !path) return;
    tapFeedback();
    let names: string[] = [];
    try {
      names = await store();
    } catch (e) {
      const reason = e instanceof Error ? e.message : '';
      Alert.alert(
        'No se pudieron guardar los adjuntos',
        /permission|WRITE|EACCES|EPERM/i.test(reason)
          ? 'La app no tiene permiso de escritura en la carpeta de este proyecto. Dale «Acceso a todos los archivos» en Ajustes del teléfono → Aplicaciones → PyroHorns → Permisos, o clona el proyecto en el almacenamiento interno de la app. Tu mensaje no se envió.'
          : reason || 'Inténtalo otra vez.',
      );
      return;
    }
    const message = withAttachments(text, names);
    if (chat?.busy) {
      // Ocupado: queda en la lista de espera (o reemplaza la que se estaba editando).
      const queue = useQueue.getState();
      if (!(editing && queue.update(queueKey, editing, message))) queue.add(queueKey, { text: message });
    } else {
      queue_resume();
      send(path, message, share);
    }
    setEditing(null);
    setText('');
    setAttached([]);
  };
  /** Los «scripts» del proyecto, leídos al abrir el panel. */
  const scripts = useMemo(() => {
    if (!panel) return [];
    try {
      return scriptsOf(new File(`file://${hostPath(path, linuxState('debian').workspace)}/package.json`).textSync());
    } catch {
      return [];
    }
  }, [panel, path]);
  const run = (key: string, command: string) => {
    closePanel();
    terminalQueue(`debian#${key}`, `${command}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: key } });
  };
  const mapProject = () => {
    closePanel();
    void runJob(graphifyInstallScript(), share, 'Preparando el mapa del proyecto…').then(
      ({ code, output }) => {
        if (code === 0) send(path, GRAPHIFY_COMMAND, share);
        else Alert.alert('No se pudo preparar Graphify', output.split('\n').slice(-6).join('\n'));
      },
      (e: unknown) => Alert.alert('No se pudo preparar Graphify', e instanceof Error ? e.message : 'Inténtalo otra vez.'),
    );
  };
  const publish = () =>
    Alert.alert('Subir a GitHub', 'Guarda todos los cambios y los envía; si el proyecto no está allí, crea un repositorio privado.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Subir',
        onPress: () => {
          closePanel();
          void runJob(publishScript(path, name || 'proyecto'), share, `Subiendo ${name}…`).then(
            ({ code, output }) => Alert.alert(code === 0 ? 'Subido' : 'No se pudo subir', code === 0 ? name : output.split('\n').slice(-6).join('\n')),
            (e: unknown) => Alert.alert('No se pudo subir', e instanceof Error ? e.message : 'Inténtalo otra vez.'),
          );
        },
      },
    ]);

  const terminal = () => {
    const session = sessionName(path);
    const cmd =
      agent === 'claude'
        ? claudeCommand(path, options)
        : agent === 'codex' || agent === 'opencode' || agent === 'agy'
          ? cliCommand(agent, hostPath(path, linuxState('debian').workspace), options.access)
          : claudeCommand(path, options);
    terminalQueue(`debian#${session}`, `${cmd}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session } });
  };

  return (
    <Screen bar={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 6 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}>
          <Icon name="back" size={22} color={pal.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <T weight="semibold" numberOfLines={1}>{name || path}</T>
          <Pressable onPress={() => setSettingsOpen(true)} accessibilityRole="button" accessibilityLabel="Elegir entorno, agente y modelo" style={{ alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 999, backgroundColor: pal.surface2, paddingHorizontal: 9, paddingVertical: 3 }}>
            <T size={11} tone="muted" numberOfLines={1}>{agent === 'cloud' ? `${agentName} · ${cloudProvider?.name ?? 'elige proveedor'} · ${chosenModel ?? 'elige modelo'}` : `${agentName} · ${chosenModel ?? (agent === 'claude' ? 'modelo de Claude Code' : 'modelo por defecto')} · ${ACCESS.find((a) => a.id === options.access)!.label}${options.effort && isClaude ? ` · ${options.effort}` : ''}${restartAfter ? ' · se aplica al terminar' : ''}`}</T>
          </Pressable>
        </View>
        <Chip label="☰ Herramientas" onPress={() => setPanel(true)} />
      </View>
      {finding ? (
        <ChatSearchBar
          query={query}
          onQuery={(q) => {
            setQuery(q);
            setAt(0);
          }}
          count={matches.length}
          index={at}
          onStep={(d) => goTo(stepMatch(at, matches.length, d))}
          onClose={() => {
            setFinding(false);
            setQuery('');
            setAt(0);
          }}
        />
      ) : null}
      <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(x, i) => `${i}-${x.id}`}
          renderItem={({ item, index }) =>
            matches.includes(index) ? (
              <View style={{ borderRadius: 18, borderWidth: 2, borderColor: matches[at] === index ? ring : `${ring}59`, padding: 2 }}>
                <Row item={item} path={path} />
              </View>
            ) : (
              <Row item={item} path={path} />
            )
          }
          onScrollToIndexFailed={(info) => {
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: false, viewPosition: 0.3 }), 120);
          }}
          contentContainerStyle={{ padding: 10, gap: 8 }}
          {...follow.scrollProps}
          onContentSizeChange={() => follow.following.current && list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={resumes ? <T tone="muted">Se retoma la conversación anterior de este proyecto.</T> : <Welcome agent={agent} agentName={agentName} onPick={quickSend} />}
          ListFooterComponent={
            <View style={{ gap: 2, paddingTop: 4, paddingHorizontal: 4 }}>
              {chat?.busy ? <T size={12} tone="muted">{agentName} está trabajando…</T> : null}
              <T size={11} tone="muted" accessibilityLabel={`Consumo del agente: ${consumption}`}>{`Consumo del agente · ${consumption}`}</T>
            </View>
          }
        />
        {follow.away ? (
          <View style={{ alignItems: 'center' }}>
            <Button label="↓ Ir al final" onPress={() => { follow.resume(); list.current?.scrollToEnd({ animated: true }); }} />
          </View>
        ) : null}
        {paused && !busy ? (
          <QuotaCard
            stop={paused}
            authorized={paused.authorized}
            asks={options.access === 'ask'}
            onAuthorize={() => (tapFeedback(), startWait(path, share))}
            onCancel={() => endWait(path)}
            onNow={() => (queue_resume(), send(path, RESUME_MESSAGE, share))}
          />
        ) : null}
        <View style={{ paddingHorizontal: 8 }}>
          <QueueList queueKey={queueKey} onEdit={(q) => { setEditing(q.id); setText(q.text); }} />
        </View>
        {lastAsk && previewDone !== lastAsk.id ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 6 }}>
            <Pressable
              onPress={() => (setPreview(offer ? [offer] : []), setPreviewDone(lastAsk.id), setOffer(null))}
              accessibilityRole="button"
              accessibilityLabel="Abrir la vista previa"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface, paddingHorizontal: 14, paddingVertical: 9 }}
            >
              <T size={14}>🌐</T>
              <T size={13} weight="semibold">Vista previa</T>
            </Pressable>
            <View style={{ flex: 1 }} />
            <Button label="✕" onPress={() => setPreviewDone(lastAsk.id)} />
          </View>
        ) : null}
        {offer && !(lastAsk && previewDone !== lastAsk.id) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 4 }}>
            <T size={12} tone="muted" style={{ flex: 1 }}>{`Hay algo corriendo en el puerto ${offer}.`}</T>
            <Button label="Ver vista previa" strong onPress={() => { setPreview([offer]); setOffer(null); }} />
            <Button label="✕" onPress={() => setOffer(null)} />
          </View>
        ) : null}
        {attached.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 8, paddingBottom: 4 }}>
            {attached.map((a, i) => (
              <Pressable key={`${a.uri}-${i}`} onPress={() => setAttached((list) => list.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Quitar ${a.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, borderWidth: 1, borderColor: pal.line, padding: 5 }}>
                {imageAttachment(a.name) ? <Image source={{ uri: a.uri }} style={{ width: 34, height: 34, borderRadius: 8 }} /> : <T size={18}>📄</T>}
                <T size={12} numberOfLines={1} style={{ maxWidth: 145 }}>{a.name}</T>
                <T size={13} tone="muted">✕</T>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={{ paddingHorizontal: 8, paddingTop: 4, paddingBottom: Math.max(8, insets.bottom), gap: 8 }}>
          {/* El botón de enviar va junto al cuadro: se ve y se toca con el teclado abierto. */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder={`Mensaje para ${agentName}`}
              placeholderTextColor={pal.muted}
              accessibilityLabel={`Mensaje para ${agentName}`}
              style={{ flex: 1, minHeight: 48, maxHeight: 140, borderRadius: 18, backgroundColor: pal.surface, color: pal.text, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' }}
            />
            {chat?.busy ? (
              <>
                {text.trim() || attached.length ? <Round label="＋" name="Dejar en la lista de espera" onPress={submit} /> : null}
                <Round label="■" name="Detener" onPress={() => { useQueue.getState().pause(queueKey, true); stop(path); }} />
              </>
            ) : (
              <Round label="➤" name="Enviar" onPress={submit} dim={!text.trim() && !attached.length} />
            )}
          </View>
          <Modal visible={more} transparent animationType="fade" onRequestClose={() => setMore(false)}>
            <Pressable style={{ flex: 1 }} onPress={() => setMore(false)} accessibilityLabel="Cerrar el menú de adjuntos">
              <View style={{ position: 'absolute', left: 14, bottom: insets.bottom + 62, minWidth: 190, borderRadius: 18, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line, paddingVertical: 6, elevation: 8 }}>
                {([
                  { emoji: '📄', label: 'Archivo', run: () => attach(async () => (await pickDocuments({ multiple: true })).map((d) => ({ uri: d.uri, name: d.name }))) },
                  { emoji: '📷', label: 'Cámara', run: () => takePhoto() },
                  { emoji: '🖼️', label: 'Galería', run: () => pickGallery() },
                ]).map((o) => (
                  <Pressable key={o.label} onPress={() => { setMore(false); void o.run(); }} accessibilityRole="button" accessibilityLabel={o.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 }}>
                    <T size={20}>{o.emoji}</T>
                    <T size={16}>{o.label}</T>
                  </Pressable>
                ))}
              </View>
            </Pressable>
          </Modal>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable onPress={() => { Keyboard.dismiss(); setMore((v) => !v); }} accessibilityRole="button" accessibilityLabel="Añadir archivo, cámara o galería" accessibilityState={{ expanded: more }} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.surface2 }}>
              <Icon name={more ? 'close' : 'plus'} size={20} />
            </Pressable>
            <View style={{ flex: 1 }} />
            <Pressable onPress={dictate} accessibilityRole="button" accessibilityLabel={rec === 'listening' ? 'Terminar de dictar' : 'Dictar por voz'} accessibilityState={{ selected: rec === 'listening' }} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: rec === 'listening' ? pal.surface2 : 'transparent' }}>
              {rec === 'transcribing' ? <ActivityIndicator color={pal.ink} /> : rec === 'listening' ? <Icon name="stop" size={20} plasma /> : <ColorTile name="mic" size={34} />}
            </Pressable>
            {isClaude ? (
              <Pressable onPress={() => setUsage(true)} accessibilityRole="button" accessibilityLabel={five ? `Uso de 5 horas: ${five.percent} por ciento` : 'Uso del plan'} hitSlop={8}>
                <Ring percent={five?.percent ?? 0} size={30} color={theme.colors[1]} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
      {preview ? <Preview initial={preview} path={path} share={share} onClose={closePreview} /> : null}
      <SidePanel
        open={panel}
        onClose={closePanel}
        title="Herramientas"
        footer={
          <>
            <T size={12} weight="semibold">Esta conversación</T>
            <T size={11} tone="muted">{spent ? `${thousands(spent.read)} leídos · ${thousands(spent.written)} escritos · US$${spent.cost.toFixed(2).replace('.', ',')}` : 'Aún sin respuestas'}</T>
            <T size={11} tone="muted" numberOfLines={1}>{path}</T>
          </>
        }
      >
        <PanelRow emoji="🌐" title="Vista previa" subtitle="Se enciende sola" highlight onPress={() => (closePanel(), setPreview([]))} />
        <PanelRow emoji="📂" title="Archivos del proyecto" subtitle="Ver, compartir, guardar o borrar" onPress={() => (closePanel(), router.push({ pathname: '/proyecto-archivos', params: { path, name } }))} />
        <PanelRow emoji="🧩" title="Servidores MCP" subtitle="Herramientas extra para Claude Code" onPress={() => (closePanel(), router.push({ pathname: '/mcp-servidores', params: { path, name } }))} />
        <PanelRow emoji="⌨️" title="Terminal" subtitle={`${agentName} en esta carpeta`} onPress={() => (closePanel(), terminal())} />
        {scripts.map((s) => (
          <PanelRow key={s.name} emoji="▶️" title={s.name} subtitle={s.command} onPress={() => run(`run-${sessionName(path)}`, `cd '${path.replace(/'/g, `'\\''`)}' && npm run ${s.name}`)} />
        ))}
        <PanelRow emoji="🗺️" title="Mapear este proyecto" subtitle="Grafo de dependencias (Graphify) para que no releas todo cada vez" onPress={mapProject} />
        <PanelRow emoji="🐙" title="Subir a GitHub" subtitle="Guarda y envía los cambios" onPress={publish} />
        {GH_ACTIONS.map((a) => (
          <PanelRow key={a.label} emoji="🐙" title={a.label} onPress={() => run('github', ghScript(path, a.command))} />
        ))}
        <PanelRow emoji="✨" title="Habilidades" subtitle="Para Claude Code y el chat" onPress={() => (closePanel(), router.push('/habilidades'))} />
        {agent === 'opencode' ? <PanelRow emoji="🔑" title="Proveedores de OpenCode" subtitle="Claves y cuentas para los modelos que no son gratis" onPress={() => (closePanel(), router.push('/opencode-proveedores'))} /> : null}
        <PanelRow emoji="⚙️" title="Opciones" subtitle="Agente, acceso, modelo y pensamiento" onPress={() => (closePanel(), setSettingsOpen(true))} />
        <PanelRow emoji="🔍" title="Buscar en la conversación" onPress={() => (closePanel(), setFinding(true))} />
        <PanelRow emoji="🆕" title="Nueva conversación" onPress={() => (closePanel(), reset(path))} />
      </SidePanel>
      <UsageSheet open={usage} onClose={() => setUsage(false)} limits={limits} />
      <Sheet open={settingsOpen} onClose={closeSettings}>
        <View style={{ gap: 10, paddingBottom: 8 }}>
          <T weight="semibold">Agente</T>
          <Chips values={[...AGENTS_CLI, { id: 'cloud', label: '☁️ Nube (API)' }]} value={options.agent ?? 'claude'} onPick={pickAgent} />
          {agent !== 'cloud' ? (
            <>
              <T weight="semibold">Nivel de acceso</T>
              <Chips values={ACCESS} value={options.access} onPick={(access) => change({ access })} />
              <T size={11} tone="muted">
                {agent === 'claude'
                  ? 'Claude Code: en «Solo plan» no toca archivos; en «Preguntar» Pide permiso desde las tarjetas del chat.'
                  : agent === 'agy'
                    ? 'Antigravity: «Solo plan» y «Preguntar» planifican; «Aceptar ediciones» y «Acceso total» dejan cambiar archivos.'
                    : agent === 'opencode'
                      ? 'OpenCode: en «Solo plan» trabaja con el agente de planificación; con más acceso puede cambiar archivos y pide permiso en las tarjetas.'
                      : 'Codex: «Solo plan» rechaza los cambios; «Preguntar» te los pide en las tarjetas; «Aceptar ediciones» y «Acceso total» los aprueban solos.'}
              </T>
            </>
          ) : (
            <>
              <T weight="semibold">Proveedor</T>
              <Chips
                values={CLOUD_COMPANIES.map((c) => ({ id: c.id, label: c.name }))}
                value={options.cloudProvider ?? ''}
                onPick={(p) => change({ cloudProvider: p || undefined, model: undefined })}
              />
              <T size={11} tone="muted">Llama directamente a la API del proveedor. Las claves se guardan en Ajustes → Agente en la nube. No tiene acceso al código: puedes pedirle ayuda, pero los cambios los aplicas tú o con otro agente.</T>
            </>
          )}
          <T weight="semibold">Modelo</T>
          <Chips values={modelChoices} value={options.model ?? ''} onPick={(m) => change({ model: m || undefined })} />
          {agent === 'codex' && !codexModels.length ? <T size={11} tone="muted">Codex aún no dio sus modelos (necesita estar instalado y con sesión): se usará el suyo por defecto.</T> : null}
          {agent === 'agy' && !agyModels.length ? <T size={11} tone="muted">Entra en Antigravity y actualiza sus modelos en Ajustes → Inicio de sesión.</T> : null}
          {agent === 'opencode' && !openCodeModels.length ? <T size={11} tone="muted">Enciende OpenCode y actualiza sus modelos en Ajustes → Inicio de sesión.</T> : null}
          {agent === 'cloud' && !modelChoices.length ? <T size={11} tone="muted">Elige primero un proveedor para ver sus modelos.</T> : null}
          {isClaude ? (
            <>
              {models.find((m) => m.value === options.model)?.hint ? <T size={11} tone="muted">{models.find((m) => m.value === options.model)!.hint}</T> : null}
              <T weight="semibold">Pensamiento</T>
              <Chips values={[{ id: '', label: 'Normal' }, ...EFFORTS.map((e) => ({ id: e, label: e }))]} value={options.effort ?? ''} onPick={(e) => change({ effort: e || undefined })} />
            </>
          ) : null}
          <T size={12} tone="muted">El cambio vale desde el siguiente mensaje y la conversación sigue donde estaba.</T>
        </View>
      </Sheet>
    </Screen>
  );
}
