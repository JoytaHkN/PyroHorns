import { filterObscuredTouches, hasAllFilesAccess } from '@pyrohorns/llama';
import { firstThought } from '@/lib/process-steps';
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { makeDirectoryAsync as legacyMkdir, copyAsync as legacyCopy } from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { endWait, startWait } from '@/lib/quota-wait';
import { QuotaCard } from '@/components/quota-card';
import { tapFeedback } from '@/lib/haptic';
import { useFollow } from '@/lib/use-follow';
import { ChatSearchBar } from '@/components/chat-search';
import { AgentOptions, useModelChoices } from '@/components/agent-options';
import { MetodoFranja, MetodoPanel } from '@/components/metodo-proyecto';
import { AddButton, AttachMenu, ComposerShell, MicButton, SendButton, useComposerInput } from '@/components/composer-parts';
import { Action, ReplyActions, TimeStamp, useCopy } from '@/components/message-actions';
import { Chip } from '@/components/premium';
import { Ring } from '@/components/ring';
import { PanelRow, SidePanel } from '@/components/side-panel';
import { CodexUsageSheet, UsageSheet } from '@/components/usage-sheet';
import { codexCirculo } from '@/lib/codex-uso';
import { AGENT_QUOTA_PROVIDER } from '@/lib/smo/transfer';
import { useAgentCupo } from '@/store/agent-cupo';
import { RESUME_MESSAGE, current, spentText, totalSpent } from '@/lib/claude-usage';
import { GRAPHIFY_COMMAND, graphifyInstallScript } from '@/lib/graphify';
import { runJob } from '@/lib/linux-job';
import { applyMethodology, confirmMethodology } from '@/lib/metodologia-run';
import { scriptsOf } from '@/lib/project-actions';
import { GH_ACTIONS, ghScript, publishScript } from '@/lib/projects';
import { useClaude } from '@/store/claude';
import { useKeyboardOpen } from '@/components/use-keyboard-open';
import { QueueList } from '@/components/queue-list';
import { Glass } from '@/components/glass';
import { Sheet } from '@/components/sheet';
import { Icon, Tile3D } from '@/components/icons';
import { Markdown } from '@/components/markdown';
import { ImagenesDeRespuesta } from '@/components/imagenes-respuesta';
import { Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { AgentItem } from '@/lib/agent-chat';
import { findMatches, stepMatch } from '@/lib/chat-search';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { type WorkshopAgent } from '@/store/agent';
import { asksForPreview } from '@/lib/preview-ask';
import { listen, stopMic } from '@/lib/voice/listen';
import { voiceModelInstalled } from '@/lib/voice/model';
import { cleanTranscript } from '@/lib/voice/text';
import { FileChip, ImageThumb, PendingThumb, ThumbRow } from '@/components/attachment-thumbs';
import { ATTACH_DIR, agentSeesImages, attachName, hostPath, isImageFile, isVideoFile, splitAttachments, withAttachments, type ImageText } from '@/lib/attachments';
import { readAttachedImages, readVideoAttachments } from '@/lib/ocr';
import { videoTextBlock } from '@/lib/video-texto';
import { pickDocuments } from '@/lib/pick';
import { probePorts, previewUrl } from '@/lib/preview';
import { ACCESS, claudeCommand, EFFORT_LABEL, PROMPT_PRESETS, sessionName, type WorkshopOptions } from '@/lib/workshop';
import { cliCommand } from '@/data/agent-clis';
import { usePreview } from '@/store/preview';
import { AGENT_NAME, useAgent } from '@/store/agent';
import { dueNext, useQueue } from '@/store/queue';
import { refrescarUsoGo } from '@/lib/opencode-uso';
import { useSettings, workshopOf } from '@/store/settings';
import { cuentaDe, cupoKey, dualOfAgent, SLOT_LABEL } from '@/lib/cuentas-dobles';
import { sessionOf } from '@/store/local-agents';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';
import { AgentQuestionModal } from '@/components/question-modal';
import { WorkshopReliefButton } from '@/components/relief-button';
import { ChatDock } from '@/components/local-preview';
import { PreguntasCard, VistaPreviaCard } from '@/components/bloques-chat';
import { leerPreguntas, leerVistaPrevia, preguntasComoTexto } from '@/lib/bloques-chat';
import { useTheme } from '@/theme/use-palette';
import { revisarConsumoPasado } from '@/lib/consumo-pasado-run';

const STATUS = { running: 'En curso…', ask: 'Espera tu permiso', done: 'Hecho', error: 'Falló', denied: 'No permitido' };

const imageAttachment = (name: string) => /\.(?:avif|gif|jpe?g|png|webp)$/i.test(name);

function Button({ label, onPress, strong, name }: { label: string; onPress: () => void; strong?: boolean; name?: string }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" accessibilityLabel={name ?? label} style={{ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 7, backgroundColor: strong ? pal.ink : pal.surface2 }}>
      <T size={13} weight="semibold" style={strong ? { color: pal.bg } : undefined}>{label}</T>
    </Pressable>
  );
}

/** Razonamiento del agente: plegado por defecto; al tocar se despliega. */
function ThinkingBlock({ text }: { text: string }) {
  const pal = usePalette();
  const gist = useMemo(() => firstThought(text), [text]);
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
      {!open && gist ? <T size={12} tone="muted" numberOfLines={2}>{`💭 ${gist}`}</T> : null}
      {open ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: pal.line, paddingLeft: 10 }}>
          <T size={12} tone="muted" selectable leading={1.5}>{text}</T>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Una respuesta del agente, con los mismos iconos que el chat. Los bloques ```preguntas y ```vista-previa salen como tarjetas
 * (pedido del 2026-12-30): las preguntas se contestan tocando solo en la última respuesta (`onAnswer`); en las anteriores quedan
 * como lista.
 */
function Answer({ text, at, path, onAnswer, waiting = 0 }: { text: string; at?: number | undefined; path: string; onAnswer?: ((text: string) => void) | undefined; waiting?: number }) {
  const blocks = useMemo(() => {
    const q = leerPreguntas(text);
    const afterQ = q ? q.resto : text;
    const v = leerVistaPrevia(afterQ, path);
    const body = v ? v.resto : afterQ;
    return { q, v, body, plain: q ? [body, preguntasComoTexto(q.preguntas)].filter(Boolean).join('\n\n') : body };
  }, [text, path]);
  const { q, v, body, plain } = blocks;
  return (
    <View style={{ gap: 6 }}>
      {(q && !onAnswer ? plain : body) ? <Markdown text={q && !onAnswer ? plain : body} selectable /> : null}
      <ImagenesDeRespuesta text={body} path={path} />
      {v ? <VistaPreviaCard proyecto={path} archivo={v.archivo} /> : null}
      {q && onAnswer ? <PreguntasCard preguntas={q.preguntas} onEnviar={onAnswer} enEspera={waiting} /> : null}
      <ReplyActions text={plain} at={at} />
    </View>
  );
}

function Row({ item, path, onEdit, onAnswer, waiting }: { item: AgentItem; path: string; onEdit: (text: string) => void; onAnswer?: ((text: string) => void) | undefined; waiting?: number }) {
  const pal = usePalette();
  const copy = useCopy();
  const [all, setAll] = useState(false);
  const [details, setDetails] = useState(false);
  const shown = useMemo(() => (item.kind === 'user' ? splitAttachments(item.text) : { body: '', files: [] as string[] }), [item]);
  if (item.kind === 'user')
    return (
      // La burbuja usa todo el ancho (mismos bordes que la respuesta); editar y copiar van debajo, a la derecha.
      <View style={{ alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: '100%', gap: 2 }}>
        <Glass fire style={{ maxWidth: '100%', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
          {shown.body ? <T selectable leading={1.47}>{shown.body}</T> : null}
          {shown.files.length ? (
            <ThumbRow topGap={!!shown.body}>
              {shown.files.map((f) => {
                const name = f.split('/').pop() ?? f;
                const url = `file://${hostPath(path, linuxState('debian').workspace)}/${f}`;
                return isImageFile(name) ? <ImageThumb key={f} url={url} name={name} /> : <FileChip key={f} name={name} />;
              })}
            </ThumbRow>
          ) : null}
        </Glass>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          <Action icon="edit" label="Editar y reenviar" onPress={() => onEdit(item.text)} />
          <Action icon="copy" label="Copiar mensaje" onPress={() => copy(item.text, 'Mensaje copiado')} />
          <View style={{ justifyContent: 'center' }}><TimeStamp at={item.at} /></View>
        </View>
      </View>
    );
  if (item.kind === 'text') return <Answer text={item.text} at={item.at} path={path} onAnswer={onAnswer} waiting={waiting} />;
  if (item.kind === 'thinking') return <ThinkingBlock text={item.text} />;
  if (item.kind === 'note') return <T size={13} tone="muted" selectable>{item.text}</T>;
  return (
    <Glass style={{ borderRadius: 14, padding: 10, gap: 6 }}>
      <Pressable onPress={() => setDetails((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: details }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T size={13} weight="semibold" style={{ flex: 1 }}>{`${item.name === 'Task' || item.name === 'Agent' ? '🤖 Subagente' : item.name} · ${STATUS[item.status]}`}</T>
        <T size={12} tone="muted">{details ? '⌃' : '›'}</T>
      </Pressable>
      {(item.status !== 'done' && item.status !== 'ask') || details ? <T size={12} weight="mono" selectable numberOfLines={details ? 8 : 2}>{item.detail}</T> : null}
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

const AGENT_EMOJI: Record<WorkshopAgent, string> = { claude: '🟠', codex: '🟢', opencode: '🔵', agy: '🅰️', dsh: '🐋', cloud: '☁️', local: '🧠' };

/** Ideas para empezar (como la pantalla de inicio de and-code): tocar una la manda directo, sin tener que escribirla. */
const STARTERS = [
  { emoji: '🧩', text: 'Explica cómo está estructurado este proyecto' },
  { emoji: '🐞', text: 'Encuentra y corrige un error' },
  { emoji: '🧪', text: 'Escribe pruebas para el código que cambié' },
  { emoji: '📝', text: 'Revisa mis cambios sin confirmar' },
];

/** Quinta idea fija (P065): no manda un mensaje, abre «Probadores con IA» (agentes que prueban el APK en teléfonos virtuales). */
const PROBADORES_STARTER = { emoji: '📲', text: 'Prueba mi app en teléfonos virtuales con IA' };

/** Pantalla de un cuadro vacío: de qué agente es, el nombre y 5 ideas (la última abre Probadores con IA) para no partir de la nada. */
function Welcome({ agent, agentName, onPick, onProbadores }: { agent: WorkshopAgent; agentName: string; onPick: (text: string) => void; onProbadores: () => void }) {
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
        <Pressable onPress={onProbadores} accessibilityRole="button" accessibilityLabel={PROBADORES_STARTER.text}>
          <Glass style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 14 }}>
            <T size={17}>{PROBADORES_STARTER.emoji}</T>
            <T size={14} style={{ flex: 1 }}>{PROBADORES_STARTER.text}</T>
          </Glass>
        </Pressable>
      </View>
    </View>
  );
}

/** Chat del Taller: Claude Code en un proyecto, separado de las conversaciones generales. */
/** Proyectos a los que ya se intentó aplicar la metodología en esta sesión de la app. */
const autoTried = new Set<string>();

export default function WorkshopChat() {
  const typing = useKeyboardOpen();
  const ring = useTheme().colors[1];
  // P065: `prefill` deja escrito un mensaje (un hallazgo de «Probadores con IA») para revisarlo y enviarlo.
  const { path = '', name = '', prefill } = useLocalSearchParams<{ path: string; name?: string; prefill?: string }>();
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  // Una sola conversación en vivo por proyecto: su clave es la ruta. Las demás quedan guardadas en «Conversaciones».
  const key = path;
  const chat = useAgent((s) => s.chats[key]);
  // Tras cerrar la app, recupera lo guardado antes de que un mensaje nuevo lo pise.
  useEffect(() => {
    if (path) useAgent.getState().restore(key);
  }, [key, path]);
  const { send, stop, reset, refresh } = useAgent.getState();
  // Cada proyecto tiene su agente, modelo y acceso (P098): cambiar los de uno no toca los de otro, y varios trabajan a la vez.
  const setOptions = (patch: Partial<WorkshopOptions>) => useSettings.getState().setWorkshop(patch, key);
  const options = useSettings((s) => workshopOf(s, key));
  useEffect(() => {
    // Al abrirlo por primera vez se le fijan las opciones de ahora: así no lo mueven los cambios de otros proyectos ni los predeterminados.
    if (path) useSettings.getState().pinWorkshop(key);
    refrescarUsoGo(); // el reparto de OpenCode Go decide con el uso de ahora (ventana más apretada)
  }, [key, path]);
  const jumpFloating = useSettings((s) => s.jumpFloating);
  const agent = options.agent ?? 'claude';
  const claudeResume = useSettings((s) => !!s.agentSessions[key]);
  const resumes = agent === 'claude' ? claudeResume : agent === 'agy' ? !!sessionOf('agy', `taller:${key}`) : agent === 'opencode' ? !!sessionOf('opencode', `taller:${key}`) : agent === 'dsh' ? !!sessionOf('dsh', `taller:${key}`) : false;
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [text, setText] = useState('');
  useEffect(() => {
    if (prefill) setText(prefill);
  }, [prefill]);
  const [attached, setAttached] = useState<{ uri: string; name: string }[]>([]);
  // Mientras la app lee el texto de las imágenes (OCR) o saca lo que hay en un video el mensaje aún no sale: aquí, qué va leyendo.
  const [reading, setReading] = useState('');
  const sending = useRef(false);
  // «Enviar ya» (o salir de la pantalla): se para la lectura (ffmpeg, OCR, dictado) y el mensaje sale con lo que haya.
  const readStop = useRef(false);
  useEffect(() => () => {
    readStop.current = true;
  }, []);
  const [more, setMore] = useState(false);
  const input = useComposerInput();
  const [preview, setPreview] = useState<number[] | null>(null);
  const [offer, setOffer] = useState<number | null>(null);
  // La pestañita de vista previa solo aparece cuando el último mensaje la pidió, y se va al tocarla o cerrarla.
  const [previewDone, setPreviewDone] = useState<string | null>(null);
  const seen = useRef<number[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Lista de espera: lo que se escribe mientras trabaja sale solo, en orden, cuando queda libre.
  const queueKey = `taller:${key}`;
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
  const [codexUsageOpen, setCodexUsageOpen] = useState(false);
  const [metodoOpen, setMetodoOpen] = useState(false);
  const closeMetodo = useCallback(() => setMetodoOpen(false), []);
  const limits = useClaude((s) => s.limits);
  const spentMap = useClaude((s) => s.spent);
  const lifetime = useClaude((s) => s.lifetime);
  const spent = spentMap[key];
  const overall = useMemo(() => lifetime ?? totalSpent(spentMap), [lifetime, spentMap]);
  // Consumo de ESTE proyecto desde que se usa (pedido del 2026-12-30): el total general era el mismo en todos los proyectos.
  const projectSpent = useClaude((s) => s.projectLifetime?.[key]) ?? spent;
  // Lo de antes del 30/12 (cuando no se guardaba por proyecto) sale de los registros de Claude Code (P038, punto 3).
  useEffect(() => void revisarConsumoPasado(), []);
  const theme = useTheme();
  const five = current(limits?.fiveHour, Date.now());
  // Círculo de Codex (aprobado el 2026-12-28): su ventana principal; al tocarlo, las dos y si consta sin cupo.
  const codexUso = useAgentCupo((s) => s.codex);
  // El cupo agotado es de cada cuenta (spec 002, corrección D): el círculo mira el de la cuenta elegida.
  const codexCuenta = useSettings((s) => cuentaDe(s.cuentaAgente, 'codex'));
  const codexHasta = useAgentCupo((s) => s.until[cupoKey(AGENT_QUOTA_PROVIDER.codex ?? 'codex', codexCuenta)]);
  const codexAhora = codexCirculo(codexUso, codexHasta, Date.now());
  const isClaude = agent === 'claude';
  // Spec 002 (A): con qué cuenta trabaja el agente se ve junto a su nombre («Claude Code · Cuenta 2»).
  const dualService = dualOfAgent(agent, options.cloudProvider);
  const cuenta = useSettings((s) => (dualService ? cuentaDe(s.cuentaAgente, dualService) : null));
  const agentName = AGENT_NAME[agent];
  const agentAccount = `${agentName}${cuenta ? ` · ${SLOT_LABEL[cuenta]}` : ''}`;
  const consumption = spentText(overall);
  const chatConsumption = spentText(spent);
  const projectConsumption = spentText(projectSpent);
  const modelChoices = useModelChoices(options);
  const cloudProvider = CLOUD_COMPANIES.find((c) => c.id === (options.cloudProvider ?? ''));
  const chosenModel = modelChoices.find((m) => m.id === (options.model ?? ''))?.label;
  const paused = useClaude((s) => s.paused[key]);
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
  // Solo se contesta tocando lo que el agente dijo después del último mensaje del usuario.
  const lastUser = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) if (items[i]!.kind === 'user') return i;
    return -1;
  }, [items]);
  const itemText = (x: AgentItem) => (x.kind === 'tool' ? `${x.name} ${x.detail} ${x.output ?? ''}` : x.text);
  const matches = useMemo(() => (finding ? findMatches(items.map(itemText), query) : []), [finding, items, query]);
  const goTo = (n: number) => {
    setAt(n);
    const index = matches[n];
    if (index !== undefined) list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.3 });
  };
  const ask = items.find((x) => x.kind === 'tool' && x.status === 'ask');
  const waiting = !!ask;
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

  const change = (patch: Partial<WorkshopOptions>) => {
    setOptions(patch);
    if (chat?.busy) setRestartAfter(true);
    else refresh(key);
  };
  useEffect(() => {
    if (restartAfter && !busy) {
      refresh(key);
      setRestartAfter(false);
    }
  }, [restartAfter, busy, key, refresh]);
  /** Dictado: un toque empieza, otro termina; lo dicho entra en el cuadro para revisarlo antes de enviar. */
  const dictate = () => {
    if (rec === 'listening') {
      setRec('transcribing');
      void stopMic();
      return;
    }
    if (rec !== 'idle') return;
    if (!voiceModelInstalled()) {
      Alert.alert('Voz sin instalar', 'Instálala en Perfil → Voz y dictado (una vez).');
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

  /** Galería del teléfono: se pueden elegir varias imágenes (o videos: la app saca sus fotogramas, su texto y su audio) a la vez. */
  const pickGallery = () =>
    attach(async () => {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, quality: 0.9 });
      return picked.canceled ? [] : picked.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? (a.type === 'video' ? `video-${Date.now()}-${i}.mp4` : `imagen-${Date.now()}-${i}.jpg`) }));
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

  // Si el agente terminó con preguntas, la lista de espera aguarda tus respuestas (pedido del 2026-12-28: que la pregunta no
  // se cruce con lo que ya tenías escrito en espera).
  const asking = useMemo(() => items.slice(lastUser + 1).some((x) => x.kind === 'text' && !!leerPreguntas(x.text)), [items, lastUser]);
  useEffect(() => {
    if (asking && !busy) return;
    const next = dueNext(queueKey, busy, armed);
    if (next) send(key, next.text, share);
    const t = armed.current ? setTimeout(() => (armed.current = false), 4000) : undefined;
    return () => t && clearTimeout(t);
  }, [busy, queued, asking]); // eslint-disable-line react-hooks/exhaustive-deps

  const queue_resume = () => useQueue.getState().pause(queueKey, false);
  /** Para las ideas de la pantalla de bienvenida: un chat vacío nunca está ocupado ni tiene adjuntos pendientes. */
  // Las respuestas de una tarjeta de preguntas siguen la conversación (con la fase del Método, si hay) y no empiezan un método.
  const answerQuestions = (message: string) => {
    follow.resume();
    tapFeedback();
    queue_resume();
    send(key, message, share, 'seguir', true);
  };
  const quickSend = (message: string) => {
    follow.resume();
    tapFeedback();
    queue_resume();
    send(key, message, share);
  };
  // Un solo envío a la vez: con imágenes, leer su texto tarda unos segundos y un segundo toque no debe mandar el mensaje dos veces.
  // Enviar mientras se graba o se pasa a texto: se corta la grabación y se espera lo dictado, para que salga junto con los adjuntos.
  const [waitVoice, setWaitVoice] = useState(false);
  useEffect(() => {
    if (!waitVoice || rec !== 'idle') return;
    const t = setTimeout(() => {
      setWaitVoice(false);
      void submit();
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitVoice, rec, text]);
  const submit = async () => {
    if (!chat?.busy && !waitVoice && rec !== 'idle') {
      setWaitVoice(true);
      if (rec === 'listening') dictate();
      return;
    }
    if (sending.current) return;
    sending.current = true;
    try {
      await submitNow();
    } finally {
      sending.current = false;
    }
  };
  const submitNow = async () => {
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
    // Los agentes que no ven imágenes (OpenCode con un modelo de solo texto, locales, nube…) reciben el texto que la app lee con su OCR.
    // Con videos se lee siempre (también para Claude Code): lo leído queda en el mensaje y, si lo releva otro agente, ya lo tiene.
    const pictures = names.filter(isImageFile);
    const videos = names.filter(isVideoFile);
    const sentText = text;
    const sentFiles = attached;
    let reads: ImageText[] = [];
    let videoBlock = '';
    const readPictures = pictures.length > 0 && (videos.length > 0 || !agentSeesImages(agent, !!useSettings.getState().methodology.proxyUrl));
    if (readPictures || videos.length) {
      const root = hostPath(path, linuxState('debian').workspace);
      const files = (list: string[]) => list.map((name) => ({ name, path: `${root}/${ATTACH_DIR}/${name}` }));
      readStop.current = false;
      const stopped = () => readStop.current;
      setReading(readPictures ? 'Leyendo el texto de la imagen…' : 'Leyendo el video…');
      try {
        if (readPictures) reads = await readAttachedImages(files(pictures), setReading, stopped);
        // Ningún agente abre un video: la app saca fotogramas y hojas (ffmpeg en Debian), su texto (OCR) y el audio (dictado).
        if (videos.length) videoBlock = videoTextBlock(await readVideoAttachments(files(videos), { progress: setReading, stopped, install: true }));
      } finally {
        setReading('');
      }
    }
    const message = withAttachments(sentText, names, reads, videoBlock);
    // Leer un video tarda: se mira el estado de AHORA (no el de cuando se tocó «Enviar»).
    if (useAgent.getState().chats[key]?.busy) {
      // Ocupado: queda en la lista de espera (o reemplaza la que se estaba editando).
      const queue = useQueue.getState();
      if (!(editing && queue.update(queueKey, editing, message))) queue.add(queueKey, { text: message });
    } else {
      queue_resume();
      send(key, message, share);
    }
    setEditing(null);
    // Lo escrito o adjuntado mientras se leía no se pierde.
    setText((t) => (t === sentText ? '' : t));
    setAttached((list) => list.filter((a) => !sentFiles.includes(a)));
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
  const method = useSettings((s) => s.methodology);
  const methodApplied = useSettings((s) => s.methodProjects.includes(path));
  // Con la metodología activada, cada proyecto la recibe una vez al abrirlo (un intento por sesión: si falla, se puede aplicar a mano).
  useEffect(() => {
    if (!path || !(method.map || method.understand) || methodApplied || autoTried.has(path)) return;
    autoTried.add(path);
    confirmMethodology(path.split('/').filter(Boolean).pop() ?? path, () => void applyMethodology(path, share).catch(() => {}));
  }, [path, method.map, method.understand, methodApplied, share]);
  const understandProject = () => {
    closePanel();
    if (!method.understand) return router.push({ pathname: '/metodologia', params: { path, name } });
    send(key, agent === 'claude' ? '/understand' : 'Usa tu habilidad «understand» (Understand Anything) para analizar este proyecto y guardar su grafo.', share, 'app');
  };
  const mapProject = () => {
    closePanel();
    void runJob(graphifyInstallScript(), share, 'Preparando el mapa del proyecto…').then(
      ({ code, output }) => {
        if (code === 0) send(key, GRAPHIFY_COMMAND, share, 'app');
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
          ? cliCommand(agent, path, options.access)
          : agent === 'dsh'
            ? `cd '${path.replace(/'/g, `'\\''`)}' && dsh --profile tui`
            : claudeCommand(path, options);
    terminalQueue(`debian#${session}`, `${cmd}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session } });
  };

  return (
    <Screen bar={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 6 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/taller'))} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}>
          <Icon name="back" size={22} color={pal.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <T weight="semibold" numberOfLines={1}>{name || path}</T>
          <Pressable hitSlop={8} onPress={() => setSettingsOpen(true)} accessibilityRole="button" accessibilityLabel="Elegir entorno, agente y modelo" style={{ alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 999, backgroundColor: pal.surface2, paddingHorizontal: 9, paddingVertical: 3 }}>
            <T size={11} tone="muted" numberOfLines={1}>{agent === 'cloud' ? `${agentAccount} · ${cloudProvider?.name ?? 'elige proveedor'} · ${chosenModel ?? 'elige modelo'}` : agent === 'local' ? `${agentName} · ${options.localWhere === 'pc' ? 'Mi PC' : `Teléfono · ${chosenModel ?? 'elige modelo'}`} · ${ACCESS.find((a) => a.id === options.access)!.label}` : `${agentAccount} · ${chosenModel ?? (agent === 'claude' ? 'modelo de Claude Code' : 'modelo por defecto')} · ${ACCESS.find((a) => a.id === options.access)!.label}${options.effort && isClaude ? ` · ${EFFORT_LABEL[options.effort]}` : ''}${options.prompt ? ` · ${PROMPT_PRESETS.find((p) => p.id === options.prompt)?.label ?? ''}` : ''}${restartAfter ? ' · se aplica al terminar' : ''}`}</T>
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
      <MetodoFranja path={key} busy={busy} onSend={(t) => (follow.resume(), queue_resume(), send(key, t, share, 'seguir'))} onOpen={() => setMetodoOpen(true)} />
      <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(x, i) => `${i}-${x.id}`}
          renderItem={({ item, index }) =>
            matches.includes(index) ? (
              <View style={{ borderRadius: 18, borderWidth: 2, borderColor: matches[at] === index ? ring : `${ring}59`, padding: 2 }}>
                <Row item={item} path={key} onEdit={setText} onAnswer={index > lastUser && !chat?.busy ? answerQuestions : undefined} waiting={queued} />
              </View>
            ) : (
              <Row item={item} path={key} onEdit={setText} onAnswer={index > lastUser && !chat?.busy ? answerQuestions : undefined} waiting={queued} />
            )
          }
          onScrollToIndexFailed={(info) => {
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: false, viewPosition: 0.3 }), 120);
          }}
          contentContainerStyle={{ padding: 10, gap: 8 }}
          {...follow.scrollProps}
          onContentSizeChange={() => follow.following.current && list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={resumes ? <T tone="muted">Se retoma la conversación anterior de este proyecto.</T> : <Welcome agent={agent} agentName={agentName} onPick={quickSend} onProbadores={() => router.push({ pathname: '/probadores', params: { path, name } })} />}
          ListFooterComponent={
            <View style={{ gap: 2, paddingTop: 4, paddingHorizontal: 4 }}>
              {chat?.busy ? <T size={12} tone="muted">{agentName} está trabajando…</T> : null}
              {projectSpent && projectSpent.turns > 0 ? <T size={11} tone="muted" accessibilityLabel={`Consumo total de este proyecto: ${projectConsumption}`}>{`Consumo total del proyecto · ${projectConsumption}`}</T> : null}
            </View>
          }
        />
        {/* Una sola fila sobre el cuadro de escribir: «Ir al final», «Salto de agente» (si flota) y los «Ver …», sin taparse. */}
        <ChatDock>
          {follow.away ? <Button label="↓ Ir al final" onPress={() => { follow.resume(); list.current?.scrollToEnd({ animated: true }); }} /> : null}
          {jumpFloating ? <WorkshopReliefButton path={key} inline /> : null}
        </ChatDock>
        {paused && !busy ? (
          <QuotaCard
            stop={paused}
            authorized={paused.authorized}
            asks={options.access === 'ask'}
            onAuthorize={() => (tapFeedback(), startWait(key, share))}
            onCancel={() => endWait(key)}
            onNow={() => (queue_resume(), send(key, RESUME_MESSAGE, share, 'seguir'))}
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
        {attached.length || reading ? (
          // Una sola fila que se desliza hacia los lados: con muchas imágenes la caja de escribir no se queda sin sitio.
          <View style={{ paddingBottom: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12 }}>
              <T size={11} tone="muted" numberOfLines={typing ? 1 : 2} style={{ flexShrink: 1 }}>{reading || (typing ? `${attached.length} ${attached.length === 1 ? 'adjunto' : 'adjuntos'}` : `${attached.length} ${attached.length === 1 ? 'adjunto' : 'adjuntos'} · toca una imagen para verla · ✕ para quitarla`)}</T>
              {reading ? (
                // Para la lectura (ffmpeg, OCR, dictado) y envía con lo que haya: el mensaje dice qué quedó sin leer.
                <Pressable onPress={() => { readStop.current = true; }} accessibilityRole="button" accessibilityLabel="Dejar de leer y enviar ya" hitSlop={8}>
                  <T size={11} weight="semibold">Enviar ya</T>
                </Pressable>
              ) : attached.length > 1 ? (
                <Pressable onPress={() => setAttached([])} accessibilityRole="button" accessibilityLabel="Quitar todos los adjuntos" hitSlop={8}>
                  <T size={11} weight="semibold">Quitar todos</T>
                </Pressable>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: typing ? 52 : 76, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 8, paddingVertical: 4 }} keyboardShouldPersistTaps="handled">
              {attached.map((a, i) => (
                <PendingThumb key={`${a.uri}-${i}`} url={a.uri} name={a.name} size={typing ? 44 : 60} image={imageAttachment(a.name)} onRemove={() => setAttached((list) => list.filter((_, j) => j !== i))} />
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View style={{ paddingBottom: insets.bottom }}>
          <ComposerShell>
            <TextInput value={text} onChangeText={setText} multiline placeholder={`Mensaje para ${agentName}`} placeholderTextColor={pal.muted} accessibilityLabel={`Mensaje para ${agentName}`} style={input} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AddButton open={more} onPress={() => { Keyboard.dismiss(); setMore((v) => !v); }} />
              <Pressable hitSlop={8} onPress={() => setSettingsOpen(true)} accessibilityRole="button" accessibilityLabel="Elegir agente y modelo" style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: pal.surface2, paddingHorizontal: 12, paddingVertical: 7 }}>
                <T size={13} weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{`${cuenta === 'terminal' ? agentAccount : agentName}${chosenModel && options.model ? ` · ${chosenModel}` : ''}`}</T>
                <T size={11} tone="muted">▾</T>
              </Pressable>
              <View style={{ flex: 1 }} />
              {isClaude ? (
                <Pressable onPress={() => setUsage(true)} accessibilityRole="button" accessibilityLabel={five ? `Uso de 5 horas: ${five.percent} por ciento` : 'Uso del plan'} hitSlop={8}>
                  <Ring percent={five?.percent ?? 0} size={30} color={theme.colors[1]} />
                </Pressable>
              ) : null}
              {agent === 'codex' ? (
                <Pressable onPress={() => { setCodexUsageOpen(true); void useAgent.getState().refreshCodexUsage(share); }} accessibilityRole="button" accessibilityLabel={codexAhora.agotadoHasta !== null ? 'Codex sin cupo por ahora' : codexAhora.principal ? `Uso de Codex: ${codexAhora.percent} por ciento` : 'Uso del plan de Codex'} hitSlop={8}>
                  <Ring percent={codexAhora.percent} size={30} color={theme.colors[1]} />
                </Pressable>
              ) : null}
              <MicButton listening={rec === 'listening'} working={rec === 'transcribing'} onPress={dictate} />
              {chat?.busy ? (
                <>
                  {text.trim() || attached.length ? <SendButton icon="plus" label="Dejar en la lista de espera" onPress={submit} /> : null}
                  <SendButton icon="stop" label="Detener" onPress={() => { useQueue.getState().pause(queueKey, true); stop(key); }} />
                </>
              ) : (
                <SendButton icon="up" label="Enviar" onPress={submit} dim={(!text.trim() && !attached.length) || !!reading} />
              )}
            </View>
          </ComposerShell>
          <AttachMenu
            visible={more}
            onClose={() => setMore(false)}
            options={[
              { emoji: '📄', label: 'Archivo', run: () => void attach(async () => (await pickDocuments({ multiple: true })).map((d) => ({ uri: d.uri, name: d.name }))) },
              { emoji: '📷', label: 'Cámara', run: () => void takePhoto() },
              { emoji: '🖼️', label: 'Galería', run: () => void pickGallery() },
              { emoji: '📷', label: 'Escanear documento', run: () => router.push('/escaner') },
            ]}
          />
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
            <T size={11} tone="muted">{chatConsumption}</T>
            <T size={12} weight="semibold" style={{ marginTop: 4 }}>Este proyecto, desde que se usa</T>
            <T size={11} tone="muted">{projectConsumption}</T>
            <T size={12} weight="semibold" style={{ marginTop: 4 }}>Todos los proyectos</T>
            <T size={11} tone="muted">{consumption}</T>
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
        <PanelRow emoji="📐" title="Método de proyecto" subtitle="Crear algo nuevo por fases: Idea → Aclarar → Plan → Tareas → Hacer" onPress={() => (closePanel(), setMetodoOpen(true))} />
        <PanelRow emoji="🧭" title="Metodología" subtitle="Mapa, entender y proxy para todos los agentes" onPress={() => (closePanel(), router.push({ pathname: '/metodologia', params: { path, name } }))} />
        <PanelRow emoji="🧠" title="Entender este proyecto" subtitle="Understand Anything: explica la arquitectura y los cambios" onPress={understandProject} />
        <PanelRow emoji="🗺️" title="Mapear este proyecto" subtitle="Grafo de dependencias (Graphify) para que no releas todo cada vez" onPress={mapProject} />
        <PanelRow emoji="🐙" title="Subir a GitHub" subtitle="Guarda y envía los cambios" onPress={publish} />
        {GH_ACTIONS.map((a) => (
          <PanelRow key={a.label} emoji="🐙" title={a.label} onPress={() => run('github', ghScript(path, a.command))} />
        ))}
        <PanelRow emoji="✨" title="Habilidades" subtitle="Para Claude Code y el chat" onPress={() => (closePanel(), router.push('/habilidades'))} />
        {agent === 'opencode' ? <PanelRow emoji="🔑" title="Proveedores de OpenCode" subtitle="Claves y cuentas para los modelos que no son gratis" onPress={() => (closePanel(), router.push('/opencode-proveedores'))} /> : null}
        <PanelRow emoji="⚙️" title="Opciones" subtitle="Agente, acceso, modelo y pensamiento" onPress={() => (closePanel(), setSettingsOpen(true))} />
        <PanelRow emoji="🔍" title="Buscar en la conversación" onPress={() => (closePanel(), setFinding(true))} />
        <PanelRow emoji="🕘" title="Conversaciones" subtitle="Retomar, renombrar, archivar o eliminar" onPress={() => (closePanel(), router.push({ pathname: '/taller-conversaciones', params: { path, name } }))} />
        <PanelRow emoji="🆕" title="Nueva conversación" subtitle="Guarda la actual en Conversaciones y deja ésta en blanco" onPress={() => (closePanel(), reset(key))} />
      </SidePanel>
      <UsageSheet open={usage} onClose={() => setUsage(false)} limits={limits} />
      <CodexUsageSheet open={codexUsageOpen} onClose={() => setCodexUsageOpen(false)} usage={codexUso} agotadoHasta={codexHasta ?? null} />
      <Sheet open={metodoOpen} onClose={closeMetodo}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
          <MetodoPanel path={key} agente={agent} onClose={closeMetodo} />
        </ScrollView>
      </Sheet>
      <Sheet open={settingsOpen} onClose={closeSettings}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
          <AgentOptions change={change} path={key} />
          <T size={12} tone="muted">El cambio vale desde el siguiente mensaje y la conversación sigue donde estaba.</T>
        </ScrollView>
      </Sheet>
      <AgentQuestionModal
        open={!!ask}
        title={`Aprobación · ${ask?.kind === 'tool' ? ask.name : ''}`}
        message={ask?.kind === 'tool' ? ask.detail : ''}
        options={[{ id: 'allow', label: 'Permitir' }, { id: 'deny', label: 'No' }]}
        onSelect={(id) => {
          if (ask?.kind === 'tool') (tapFeedback(), useAgent.getState().answer(key, ask.id, id === 'allow'));
        }}
        onClose={() => {
          if (ask?.kind === 'tool') useAgent.getState().answer(key, ask.id, false);
        }}
      />
    </Screen>
  );
}
