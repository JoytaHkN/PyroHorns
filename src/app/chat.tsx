import { router, useFocusEffect } from 'expo-router';
import { useToast } from 'heroui-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, FlatList, Platform, Pressable, ScrollView, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Alert } from '@/components/dialog';
import { forkConversation, shareConversation } from '@/lib/conversation-actions';
import { sweepAutoArchive } from '@/lib/chat-archive';
import { turnsLeft } from '@/lib/chat-stats';
import { Ring } from '@/components/ring';
import { PanelRow, SidePanel } from '@/components/side-panel';
import { Chip, Pill } from '@/components/premium';
import { useFollow } from '@/lib/use-follow';
import { desktop } from '@/lib/desktop';
import { AgentPicker } from '@/components/agent-picker';
import { Composer } from '@/components/composer';
import { ChatSearchBar } from '@/components/chat-search';
import { Mascot } from '@/components/mascot';
import { PdfChats } from '@/components/pdf-chats';
import { MessageBubble } from '@/components/message';
import { Orb } from '@/components/orb';
import { VoiceMode } from '@/components/voice-mode';
import { Glass } from '@/components/glass';
import { RoundButton, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { modeById } from '@/data/agents';
import { CLOUD_MODELS, LOCAL_MODELS, canChat, contextTokens, modelById } from '@/data/models';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { chatCapabilityScores, canTriggerChatRelief, buildChatHandoff, jumpIsCloud, pickNextChatAgent, type ChatReliefCandidate } from '@/lib/chat-relief';
import { limitFromText } from '@/lib/smo/agent-relief';
import { getCloudKey } from '@/lib/cloud';
import { ReliefButton } from '@/components/relief-button';
import { ChatDock } from '@/components/local-preview';
import { useLocalAgents } from '@/store/local-agents';
import { findMatches, stepMatch } from '@/lib/chat-search';
import { conversationTokens, formatTokens } from '@/lib/context';
import { cloudAvailable } from '@/lib/cloud';
import { errorSummary } from '@/lib/log';
import { send, sendImages, stop, instructionFor } from '@/lib/engine';
import { visionReady } from '@/lib/native';
import { discardImage, pickImage, readImageDataUrl, takePhoto, type PickedImage } from '@/lib/vision-pick';
import { cameraRequest } from '@/lib/camera-request';
import { isImageModel, unreadableImageMessage } from '@/lib/vision';
import { listen, stopMic } from '@/lib/voice/listen';
import { dictadoFalta, dictadoListo } from '@/lib/voice/model';
import { refineTranscript } from '@/lib/voice/refine';
import { cleanTranscript } from '@/lib/voice/text';
import { preloadLlamaModel } from '@/providers/llama';
import { useActiveConversation, useChat } from '@/store/chat';
import { useIdeas } from '@/store/ideas';
import { dueNext, useQueue } from '@/store/queue';
import { downloadModel, useDownloads } from '@/store/downloads';
import { DOWNLOADS } from '@/data/downloads';
import { locateModel } from '@/lib/native';
import { useEngine } from '@/store/engine';
import { activeModelId, useSettings } from '@/store/settings';
import { visit, visitBack } from '@/store/visits';
import { retomar } from '@/lib/seguir';
import { estadoMascota } from '@/lib/vivo';
import { addVoiceLevelListener } from '@pyrohorns/llama';
import { useTheme } from '@/theme/use-palette';
import { useUi } from '@/store/ui';
import { cuentaDe, SLOT_LABEL } from '@/lib/cuentas-dobles';

const SUGGESTIONS = [
  '¿Qué ecuaciones describen un sistema de tres cuerpos?',
  'Escribe un script para ordenar fotos por fecha',
  'Planifica una app de recetas en 5 pasos',
];

export default function ChatScreen() {
  const theme = useTheme();
  const ring = theme.colors[1];
  const conv = useActiveConversation();
  const native = useEngine((s) => s.native);
  const loading = useEngine((s) => s.loading);
  const searching = useEngine((s) => s.searching);
  const settings = useSettings();
  const model = modelById(activeModelId(settings));
  const [picker, setPicker] = useState(false);
  const [panel, setPanel] = useState(false);
  // P041: esta conversación (o algunos de sus mensajes) en PDF, como apunte didáctico o tal cual.
  const [pdf, setPdf] = useState(false);
  const closePanel = useCallback(() => setPanel(false), []);
  const listRef = useRef<FlatList>(null);
  // La lupa: busca en los mensajes de esta conversación y salta entre las coincidencias.
  const [searching_, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);

  const messages = conv?.messages ?? [];
  const matches = useMemo(() => (searching_ ? findMatches(messages.map((m) => m.content), query) : []), [searching_, messages, query]);
  const goTo = (n: number) => {
    setAt(n);
    const index = matches[n];
    if (index !== undefined) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.3 });
  };
  const closeSearch = () => {
    setSearching(false);
    setQuery('');
    setAt(0);
  };
  const last = messages[messages.length - 1];
  const busy = !!last && last.role === 'assistant' && (last.status === 'thinking' || last.status === 'streaming');

  /* Salto manual de agente en el chat general (R1–R5 y R9). */
  const openCodeModels = useLocalAgents((x) => x.openCode);
  const agyModels = useLocalAgents((x) => x.agy);
  const touchModel = useLocalAgents((x) => x.touch);
  const [tried, setTried] = useState<string[]>([]);
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const relief = canTriggerChatRelief({ busy, hops: tried.length, limitHit: !busy, hasRequest: !!lastUser });
  const jump = async () => {
    const keyed = [...new Set(CLOUD_COMPANIES.filter((c) => !c.keyless).map((c) => c.id))];
    const keys = new Map(await Promise.all(keyed.map(async (id) => [id, !!(await getCloudKey(id))] as const)));
    const candidates: ChatReliefCandidate[] = [
      ...LOCAL_MODELS.filter((m) => canChat(m) && !isImageModel(m) && locateModel(m.file) !== null).map((m) => ({
        id: m.id, label: m.name, provider: 'phone', available: true, scores: chatCapabilityScores(m),
      })),
      ...CLOUD_MODELS.filter((m) => m.cloud && (CLOUD_COMPANIES.find((c) => c.id === m.cloud!.provider)?.keyless || keys.get(m.cloud!.provider))).map((m) => ({
        id: m.id, label: m.name, provider: m.cloud!.provider, available: true, scores: chatCapabilityScores(m),
      })),
      ...openCodeModels.map((m) => ({
        id: m.id, label: m.name, provider: 'opencode', available: true, scores: chatCapabilityScores({ thinking: true, tools: true, defaultCtx: 65536 }),
      })),
      ...agyModels.map((m) => ({
        id: m.id, label: m.name, provider: 'agy', available: true, scores: chatCapabilityScores({ thinking: true, tools: true, defaultCtx: 65536 }),
      })),
    ];
    const next = pickNextChatAgent(candidates, [model.id, ...tried], tried.length);
    if (!next.available || !next.picked) {
      toast.show({ label: 'Salto de agente', description: next.reason ?? 'No hay otro agente listo para seguir.' });
      return;
    }
    const chosen = next.picked;
    setTried((prev) => [...prev, chosen.id]);
    useSettings.getState().setModelOverride(chosen.id);
    touchModel(chosen.id);
    const limit = last && last.role === 'assistant' ? limitFromText(last.content, Date.now()) : null;
    const answered = last && last.role === 'assistant' && last.status === 'done' && !limit;
    if (conv && lastUser && !answered) {
      const work = {
        steps: messages.filter((m) => m.role === 'assistant' && m.content.trim()).slice(-6).map((m) => (m.content.trim().split('\n')[0] ?? '').slice(0, 120)),
        files: [],
        lastText: last && last.role === 'assistant' ? last.content.slice(0, 220) : null,
      };
      const handoff = buildChatHandoff({ from: model.name, request: lastUser.content, work });
      void send(handoff, conv.id, { web: !!lastUser.web, cloud: jumpIsCloud(chosen.id, CLOUD_MODELS) });
    } else {
      toast.show({ label: 'Salto de agente', description: `Sigue ${chosen.label}; el pedido y lo hecho quedan en la conversación.` });
    }
  };

  // Lista de espera: lo escrito mientras trabaja sale solo, en orden, cuando queda libre.
  const armed = useRef(false);
  const queueKey = conv?.id ?? 'nuevo';
  const queued = useQueue((q) => (q.items[queueKey] ?? []).length);
  // Si la última respuesta terminó con preguntas, la lista de espera aguarda tus respuestas (pedido del 2026-12-28).
  const lastMsg = messages[messages.length - 1];
  const asking = !!lastMsg && lastMsg.role === 'assistant' && lastMsg.status === 'done' && /```(?:preguntas|opciones|options)[ \t]*\n/i.test(lastMsg.content);
  useEffect(() => {
    if (!conv || (asking && !busy)) return;
    const next = dueNext(conv.id, busy, armed);
    if (next) void send(next.text, conv.id, { web: !!next.web, cloud: !!next.cloud });
    // Si el envío no llega a poner el chat a trabajar, la lista no se queda trabada.
    const t = armed.current ? setTimeout(() => (armed.current = false), 4000) : undefined;
    return () => t && clearTimeout(t);
  }, [busy, queued, conv?.id, asking]); // eslint-disable-line react-hooks/exhaustive-deps
  // Archivado automático (Perfil → Archivo de chats): una sola vez al abrir el chat, nunca con la app cerrada.
  useEffect(() => {
    sweepAutoArchive();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const used = conversationTokens(messages);
  const ctx = contextTokens(model, settings.deep, settings.shortContext);

  // P9: ¿está el archivo del modelo del modo? (se mira al abrir y al cambiar de modelo).
  const [found, setFound] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web' || model.cloud || model.localAgent) return setFound(true);
    setFound(!!locateModel(model.file));
  }, [model.id, model.file, model.cloud, model.localAgent]);
  const missing = native && !model.cloud && !found;
  const downloading = useDownloads((st) => st.active[model.id] ?? null);

  // P91: ideas del día (una vez al día al abrir; «Actualizar ideas» las vuelve a pedir).
  const ideas = useIdeas((st) => st.ideas);
  const ideasBusy = useIdeas((st) => st.busy);
  const refreshIdeas = useIdeas((st) => st.refresh);
  useEffect(() => {
    if (Platform.OS !== 'web') void refreshIdeas();
  }, [refreshIdeas]);

  // Carga anticipada: al abrir el chat y al cambiar de modelo o de contexto.
  const skillId = settings.chatSkills[conv?.id ?? ''];
  const skill = settings.skills.find((s) => s.id === skillId);
  useEffect(() => {
    if (native && !model.cloud && !model.localAgent) void preloadLlamaModel({ modelId: model.id, contextTokens: ctx, system: instructionFor(model.id) });
  }, [native, model.id, model.cloud, model.localAgent, ctx, settings.mode, settings.tools, conv?.id, skillId]);

  // La animación solo con un mensaje nuevo: mientras llega la respuesta (10 veces por segundo) se encadenaban y daban tirones.
  // Y se baja solo si estás abajo: si subiste a leer, la respuesta sigue escribiéndose sin moverte.
  const shown = useRef({ id: '', count: 0 });
  const follow = useFollow();
  useEffect(() => {
    const animated = shown.current.id !== (conv?.id ?? '') || shown.current.count !== messages.length;
    shown.current = { id: conv?.id ?? '', count: messages.length };
    // Un mensaje nuevo (o cambiar de conversación) siempre lleva al final.
    if (animated) follow.resume();
    if (messages.length && follow.following.current) requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated }));
  }, [conv?.id, messages.length, last?.content.length]);
  const toEnd = () => {
    follow.resume();
    listRef.current?.scrollToEnd({ animated: true });
  };

  // Voz: el micrófono dicta al cuadro de texto; el botón de ondas abre el modo de voz (P35: sin doble toque).
  const { toast } = useToast();
  const listening = useEngine((s) => s.listening);
  const transcribing = useEngine((s) => s.transcribing);
  // Cortar ya: se avisa en el acto, porque pasar a texto tarda unos segundos y parecía que no había cortado (P33).
  const stopVoice = () => {
    const engine = useEngine.getState();
    if (!engine.listening || engine.transcribing) return;
    engine.setTranscribing(true);
    void stopMic();
  };
  /** null: cerrado; si no, si el globo estaba encendido al abrirlo. */
  const [voiceMode, setVoiceMode] = useState<{ web: boolean } | null>(null);
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  // «Atrás» deshace por orden: lo abierto, la conversación anterior, la pantalla anterior. En el inicio no sale de la app.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (picker) setPicker(false);
        else if (!visitBack() && router.canGoBack()) return false;
        return true;
      });
      return () => sub.remove();
    }, [picker]),
  );
  const voiceReady = () => {
    if (dictadoListo()) return true;
    toast.show({ label: 'Voz sin instalar', description: dictadoFalta() });
    return false;
  };
  const openVoiceMode = (web: boolean) => {
    if (useEngine.getState().listening) stopVoice();
    else if (voiceReady()) setVoiceMode({ web });
  };
  const startVoice = () => {
    if (!voiceReady()) return;
    // Aviso también cuando la grabación se corta sola.
    const offLevel = addVoiceLevelListener((e) => e.ended && useEngine.getState().setTranscribing(true));
    useEngine.getState().setListening(true);
    listen()
      .then(({ raw }) => {
        useEngine.getState().setListening(false);
        // Sin música, etiquetas ni frases de silencio: si no queda nada, no se crea mensaje (P26-A2).
        const heard = cleanTranscript(raw);
        if (!heard) {
          toast.show({ label: 'No te escuché', description: 'Prueba otra vez, más cerca del micrófono.' });
          return;
        }
        // Lo oído aparece al instante; solo las órdenes se ajustan (P35, P36).
        const refined = refineTranscript(heard);
        useEngine.getState().setDictated({ text: refined.text, ...(refined.changed ? { heard } : {}) });
      })
      .catch((e: unknown) => {
        useEngine.getState().setListening(false);
        toast.show({ variant: 'danger', label: 'No se pudo escuchar', description: errorSummary(e) });
      })
      .finally(offLevel);
  };
  // El botón del micrófono: un toque empieza y otro termina.
  const onMic = () => (useEngine.getState().listening ? stopVoice() : startVoice());

  // `spoken`: el texto se dictó, así que la respuesta puede leerse (ajuste «Responder en voz alta»).
  const onSend = (text: string, web = false, cloud = false, spoken: { heard?: string } | null = null) => {
    setTried([]);
    if (cloud && !cloudAvailable) return;
    // P20 (cámara): «sácame una foto» abre la cámara real en vez de mandar el texto a un modelo.
    if (!cloud && !web && cameraRequest(text)) {
      void takePhoto()
        .then((image) => image && onSendImage([image], '', false))
        .catch((e: unknown) => toast.show({ variant: 'danger', label: 'No se pudo usar la cámara', description: errorSummary(e).split(':').pop()?.trim() ?? 'error' }));
      return;
    }
    void send(text, conv?.id, { web, cloud, ...(spoken ? { voice: true, ...spoken } : {}) });
  };

  // Visión (P77): elegir una imagen y preguntar sobre ella con un modelo que vea (Qwen3-VL, MiniCPM-V).
  const onPickImage = async (): Promise<PickedImage | null> => {
    try {
      return await pickImage();
    } catch (e) {
      const msg = e instanceof Error && e.message.startsWith('UNREADABLE:') ? unreadableImageMessage(e.message.slice(11)) : errorSummary(e).split(':').pop()?.trim() ?? 'error';
      toast.show({ variant: 'danger', label: 'No se pudo usar la imagen', description: msg });
      return null;
    }
  };
  const onSendImage = (images: PickedImage[], text: string, ocr: boolean) => {
    setTried([]);
    void sendImages(images.map((i) => i.path), text, visionReady, conv?.id, ocr, readImageDataUrl).finally(() => images.forEach((i) => discardImage(i.path)));
  };

  // Cuánto de la memoria del modelo ocupa ya esta conversación.
  const percent = Math.min(100, Math.round((100 * used) / Math.max(1, ctx)));
  const left = turnsLeft(used, ctx, messages.length);
  const meter = (
    <Pressable onPress={() => setPanel(true)} accessibilityRole="button" accessibilityLabel={`Memoria usada: ${percent} por ciento`} hitSlop={8} style={{ alignSelf: 'center', paddingHorizontal: 4 }}>
      <Ring percent={percent} size={28} color={theme.colors[1]} />
    </Pressable>
  );
  const archived = !!conv && settings.archived.includes(conv.id);
  // Inicio con historial: la última conversación con respuesta es la protagonista (P097, piloto Inicio).
  const allConvs = useChat((s) => s.conversations);
  const seguir = useMemo(() => (messages.length === 0 ? retomar(allConvs, settings.archived, Date.now()) : null), [allConvs, settings.archived, messages.length]);
  // El proyecto al que pertenece la conversación (antes el chat abierto desde un proyecto no decía cuál era).
  const projectName = useChat((s) => (conv?.projectId ? s.projects.find((p) => p.id === conv.projectId)?.name : undefined));
  const closing = (action: () => void) => () => {
    closePanel();
    action();
  };

  return (
    <Screen tabs={!voiceMode} bar={!voiceMode} side={!voiceMode}>
      <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
        {/* Arriba solo se lee; lo que se toca está abajo (diseño A). */}
        <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* Una sola línea: el título (el tema de la conversación si ya hay una) y un chip con el modelo y el modo, que abre el
                selector. El contador de tokens ya no va fijo: está en «⋯» y el anillo avisa cuando se llena (P097, piloto Chat). */}
            {/* P116: si título y chip no caben (letra grande), el chip baja a una segunda línea en vez de encogerlos hasta cortarlos. */}
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, minWidth: 0 }}>
              <T weight="bold" size={messages.length ? 17 : 20} numberOfLines={messages.length ? 2 : 1} maxScale={1.35} noWordBreak style={{ flexShrink: 1, maxWidth: '100%' }}>
                {conv?.title ?? 'PyroHorns'}
              </T>
              <Pressable
                onPress={() => setPicker(true)}
                accessibilityRole="button"
                accessibilityLabel={`Modelo y modo: ${model.name}, ${modeById(settings.mode).label}. Toca para cambiar`}
                style={({ pressed }) => ({ flexShrink: 1, maxWidth: '100%', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(127,127,127,0.18)', opacity: pressed ? 0.7 : 1 })}
              >
                <T size={11} tone="muted" numberOfLines={1} maxScale={1.3}>
                  {modeById(settings.mode).label} · {model.name}{settings.deep ? ' · Profundo' : ''} ▾
                </T>
              </Pressable>
            </View>
            {messages.length ? meter : null}
            <RoundButton icon="menu" label="Más opciones" onPress={() => setPanel(true)} />
          </View>
          {projectName ? (
            <T size={11} tone="muted" numberOfLines={1} maxScale={1.3} style={{ marginTop: 2 }}>📁 {projectName}</T>
          ) : null}
          {messages.length && percent >= 80 ? (
            <T size={11} tone="ink" maxScale={1.3} style={{ marginTop: 2 }}>
              Memoria casi llena: ~{formatTokens(used)} / {formatTokens(ctx)} tokens
            </T>
          ) : null}
        </View>

        {searching_ ? (
          <ChatSearchBar
            query={query}
            onQuery={(q) => {
              setQuery(q);
              setAt(0);
            }}
            count={matches.length}
            index={at}
            onStep={(d) => goTo(stepMatch(at, matches.length, d))}
            onClose={closeSearch}
          />
        ) : null}
        <View style={{ flex: 1 }}>
        {messages.length === 0 ? (
          // Desplazable: con el teclado abierto no se monta sobre la barra superior (P32-9).
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingBottom: 48, gap: 12 }}
          >
            {/* Con letra grande la bienvenida (orbe y saludo) se hace más compacta: es decorativa y dejaba solo una franja para
                leer (probadora Grace). */}
            <Mascot size={settings.uiFontScale > 1 ? 90 : 130} estado={estadoMascota({ trabajando: loading || !!downloading, error: missing && !downloading })} />
            <T weight="bold" size={26} maxScale={1.15} maxFontSizeMultiplier={1.5} style={{ textAlign: 'center', marginTop: 8 }}>
              ¿En qué trabajamos hoy?
            </T>
            {loading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Orb size={10} active />
                <T size={12} tone="muted">
                  Cargando {model.name}…
                </T>
              </View>
            ) : null}
            {/* P9: primer uso sin el modelo del modo: se avisa antes de escribir y se puede bajar aquí mismo. */}
            {missing ? (
              <Glass raised style={{ alignSelf: 'stretch', borderRadius: 20, padding: 14, gap: 8 }}>
                <T weight="semibold">Falta el modelo «{model.name}»</T>
                <T size={13} tone="muted">
                  {downloading
                    ? `Descargando… ${Math.round((100 * downloading.done) / Math.max(1, downloading.total))} %`
                    : `Sin él el chat no puede responder (${(model.bytes / 1e9).toFixed(1)} GB, se descarga una vez y se comprueba su huella).`}
                </T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                  {DOWNLOADS[model.id] && !downloading ? (
                    <Pill small primary label={`Descargar (${(model.bytes / 1e9).toFixed(1)} GB)`} icon="down"
                      onPress={() => void downloadModel(model.id).then(() => setFound(!!locateModel(model.file)))} />
                  ) : null}
                  <Pill small label="Ver modelos" onPress={() => router.push('/models')} />
                </View>
              </Glass>
            ) : null}
            {seguir && !missing ? (
              <Pressable onPress={() => visit(seguir.id)} accessibilityRole="button" accessibilityLabel={`Seguir donde te quedaste: ${seguir.titulo}`} style={({ pressed }) => ({ alignSelf: 'stretch', opacity: pressed ? 0.85 : 1, marginTop: 8 })}>
                <Glass raised style={{ borderRadius: 26, padding: 18, gap: 6 }}>
                  <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>SEGUIR DONDE TE QUEDASTE</T>
                  <T size={18} weight="bold" numberOfLines={2} maxScale={1.3}>{seguir.titulo}</T>
                  <T size={13} tone="muted" numberOfLines={3} maxScale={1.3}>{`«${seguir.extracto}»`}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                    <T size={12} tone="muted">{seguir.hace}</T>
                    <Pill small primary label="Continuar ➤" onPress={() => visit(seguir.id)} />
                  </View>
                </Glass>
              </Pressable>
            ) : null}
            {/* Una tira que se desliza en vez de tres tarjetas altas; «↻» pide ideas nuevas (P097, piloto Chat). */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ alignSelf: 'stretch', flexGrow: 0, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 4 }}>
              {/* P91: lo nuevo del día en programación, informática e IA; sin conexión, las de siempre. */}
              {(ideas?.ideas.length ? ideas.ideas.map((i) => ({ key: i.url, text: i.text, prompt: i.prompt, emoji: '📰' })) : SUGGESTIONS.map((t) => ({ key: t, text: t, prompt: t, emoji: '✨' }))).map((s) => (
                <Pressable key={s.key} onPress={() => onSend(s.prompt)} accessibilityRole="button" accessibilityLabel={s.text} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, maxWidth: 300, minHeight: 48 })}>
                  <Glass style={{ borderRadius: 22, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <T size={13}>{s.emoji}</T>
                    <T size={13} numberOfLines={2} style={{ flexShrink: 1 }}>
                      {s.text}
                    </T>
                  </Glass>
                </Pressable>
              ))}
              {desktop ? null : (
                <Pressable onPress={() => void refreshIdeas(true)} disabled={ideasBusy} accessibilityRole="button" accessibilityLabel={ideasBusy ? 'Buscando ideas' : 'Actualizar ideas'} style={({ pressed }) => ({ opacity: pressed || ideasBusy ? 0.6 : 1 })}>
                  <Glass style={{ borderRadius: 999, paddingVertical: 10, paddingHorizontal: 14 }}>
                    <T size={13}>{ideasBusy ? '…' : '↻'}</T>
                  </Glass>
                </Pressable>
              )}
            </ScrollView>
          </ScrollView>
        ) : (
          <FlatList
            ref={listRef}
            {...follow.scrollProps}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={({ item, index }) =>
              matches.includes(index) ? (
                // La coincidencia actual con borde de fuego; las demás, más suave.
                <View style={{ borderRadius: 18, borderWidth: 2, borderColor: matches[at] === index ? ring : `${ring}59`, padding: 2 }}>
                  <MessageBubble m={item} convId={conv!.id} isLast={item.id === last?.id} />
                </View>
              ) : (
                <MessageBubble m={item} convId={conv!.id} isLast={item.id === last?.id} />
              )
            }
            onScrollToIndexFailed={(info) => {
              listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
              setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, animated: false, viewPosition: 0.3 }), 120);
            }}
            extraData={last?.id}
            contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12, gap: 14 }}
            // La línea de estado solo mientras trabaja (o si es de la nube): quieta, ocupaba una fila sin aportar.
            ListFooterComponent={!(busy || loading || searching || model.cloud || model.localAgent) ? undefined : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Orb size={10} active={busy || loading} />
                <T size={12} tone="muted">
                  {searching
                    ? 'Buscando en internet…'
                    : model.localAgent
                      ? `${model.name}${busy ? ' trabajando…' : ''} · ${model.localAgent.runtime === 'opencode' ? 'OpenCode' : model.localAgent.runtime === 'claude' ? `Claude Code (${SLOT_LABEL[cuentaDe(settings.cuentaAgente, 'claude')]})` : 'Antigravity'} en tu teléfono`
                      : model.cloud?.provider === 'mipc'
                      ? `${model.name}${busy ? ' generando…' : ''} · todo queda en tus equipos`
                      : model.cloud
                      ? `${model.name}${busy ? ' generando…' : ''} · en la nube: los mensajes salen del teléfono`
                      : loading
                        ? `Cargando ${model.name}…`
                        : busy
                          ? `${model.name} generando…`
                          : native
                            ? `${model.name} · en tu dispositivo`
                            : `${model.name} · respuestas simuladas`}
                </T>
              </View>
            )}
          />
        )}

        </View>

        {/* Una sola fila sobre el cuadro de escribir: «Ir al final», «Salto de agente» (si flota) y los «Ver …», sin taparse. */}
        <ChatDock>
          {follow.away && messages.length ? <Chip label="↓ Ir al final" onPress={toEnd} /> : null}
          {settings.jumpFloating ? <ReliefButton inline available={relief.available} reason={relief.reason} hops={tried.length} onPress={() => void jump()} /> : null}
        </ChatDock>

        {skill ? (
          <View style={{ alignItems: 'center', paddingBottom: 4 }}>
            <Chip label={`✨ ${skill.name}  ✕`} onPress={() => useSettings.getState().setChatSkill(conv?.id ?? '', null)} />
          </View>
        ) : null}

        {listening && !transcribing ? (
          <Pressable
            onPress={stopVoice}
            accessibilityRole="button"
            accessibilityLabel="Terminar de dictar"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 4, paddingVertical: 8 }}
          >
            <Orb size={10} active />
            <T size={12} tone="muted">
              Escuchando… toca el micrófono o aquí para terminar.
            </T>
          </Pressable>
        ) : null}

        <Composer listening={listening} onMic={onMic} onVoiceMode={openVoiceMode} orbPaused={!!voiceMode || !focused} busy={busy} onSend={onSend} onPickImage={onPickImage} onSendImage={onSendImage} queueKey={queueKey} onStop={() => {
          if (!conv) return;
          useQueue.getState().pause(conv.id, true);
          stop(conv.id);
        }} onOpenAgent={() => setPicker(true)} />
      </KeyboardAvoidingView>
      <SidePanel open={panel} onClose={closePanel} title="Esta conversación">
        <Glass raised style={{ marginHorizontal: 12, marginVertical: 6, borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ring percent={percent} size={56} stroke={6} color={theme.colors[1]} label />
          <View style={{ flex: 1, gap: 2 }}>
            <T size={13} weight="semibold">Memoria usada</T>
            <T size={11} tone="muted">{`${formatTokens(used)} de ${formatTokens(ctx)}${left === null ? '' : ` · caben unas ${left} preguntas más antes de recortar lo antiguo`}`}</T>
          </View>
        </Glass>
        <PanelRow emoji="✏️" title="Nueva conversación" onPress={closing(() => visit(null))} />
        <PanelRow emoji="🕘" title="Historial" onPress={closing(() => useUi.getState().openHistory('/chat'))} />
        <PanelRow emoji="💬" title="Modo" subtitle={modeById(settings.mode).label} onPress={closing(() => setPicker(true))} />
        <PanelRow emoji="✨" title="Habilidad" subtitle={skill?.name ?? 'Ninguna'} onPress={closing(() => setPicker(true))} />
        {model.cloud || model.localAgent ? null : (
          <PanelRow emoji={settings.shortContext ? '🪶' : '🐘'} title="Memoria" subtitle={`${settings.shortContext ? 'Ligera' : 'Amplia'} · toca para cambiar`} onPress={() => useSettings.getState().setShortContext(!settings.shortContext)} />
        )}
        {conv && messages.length ? (
          <>
            {/* Salto de agente aquí, sin botón fijo sobre el chat (pedido del 2026-12-30). */}
            <PanelRow
              emoji="🔀"
              title={tried.length ? `Salto de agente · ${tried.length}/3` : 'Salto de agente'}
              subtitle={relief.available ? 'Sigue el siguiente agente listo, con el pedido y lo hecho' : relief.reason ?? 'Aún no disponible'}
              onPress={closing(() => {
                if (relief.available) void jump();
                else toast.show({ label: 'Salto de agente', description: relief.reason ?? 'Aún no disponible.' });
              })}
            />
            <PanelRow emoji="📌" title="Botón flotante de salto" subtitle={`${settings.jumpFloating ? 'Encendido' : 'Apagado'} · toca para cambiar`} onPress={() => useSettings.getState().setJumpFloating(!settings.jumpFloating)} />
            <PanelRow emoji="🔍" title="Buscar en la conversación" onPress={closing(() => setSearching(true))} />
            <PanelRow emoji="📘" title="Guardar en PDF" subtitle="Apunte didáctico o tal cual; puedes elegir mensajes" onPress={closing(() => setPdf(true))} />
            <PanelRow emoji="📤" title="Compartir o exportar" onPress={closing(() => shareConversation(conv.id))} />
            <PanelRow emoji="🌿" title="Bifurcar" subtitle="Una copia para seguir por otro camino" onPress={closing(() => { const fork = forkConversation(conv.id); if (fork) visit(fork); })} />
            <PanelRow emoji="🗂️" title={archived ? 'Sacar del archivo' : 'Archivar'} onPress={closing(() => { useSettings.getState().toggleArchived(conv.id); if (!archived) visit(null); })} />
            <PanelRow emoji="🗑️" title="Borrar" danger onPress={closing(() => Alert.alert('¿Borrar la conversación?', 'No se puede deshacer.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => { stop(conv.id); useChat.getState().remove(conv.id); } }]))} />
          </>
        ) : null}
        <PanelRow emoji="📊" title="Uso" subtitle="Cuánto usas los modelos" onPress={closing(() => router.push('/uso'))} />
      </SidePanel>

      <AgentPicker open={picker} onOpenChange={setPicker} />
      {conv ? <PdfChats ids={[conv.id]} open={pdf} onClose={() => setPdf(false)} /> : null}
      {voiceMode ? <VoiceMode web={voiceMode.web} onClose={() => setVoiceMode(null)} /> : null}

    </Screen>
  );
}
