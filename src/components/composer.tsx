import { tapFeedback } from '@/lib/haptic';
import { desktop } from '@/lib/desktop';
import { useChat } from '@/store/chat';
import { router } from 'expo-router';
import { PERMISSIONS } from '@/lib/tools';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Image, Keyboard, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { modeById } from '@/data/agents';
import { modelById } from '@/data/models';
import { COMMANDS } from '@/lib/assistant/intents';
import { availableProfiles, chosenProfile } from '@/lib/imagegen';
import { locateModel } from '@/lib/native';
import { pickImage, pickGallery, takePhoto } from '@/lib/vision-pick';
import type { PickedImage } from '@/lib/vision-pick';
import { useIncoming } from '@/store/incoming';
import { useQueue } from '@/store/queue';
import { useEngine } from '@/store/engine';
import { activeModelId, useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette, useTheme } from '@/theme/use-palette';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QueueList } from './queue-list';
import { Glass, useGlass } from './glass';
import { ColorTile, Icon } from './icons';
import { Orb } from './orb';
import { PlasmaGradient } from './plasma';
import { SiriOrb } from './siri-orb';
import { T } from './text';

interface Props {
  busy: boolean;
  /** `web`: buscar este mensaje en internet antes de responder. `spoken`: parte del texto se dictó. */
  onSend: (text: string, web: boolean, cloud: boolean, spoken: { heard?: string } | null) => void;
  onStop: () => void;
  /** Clave de la lista de espera de este chat (su conversación). */
  queueKey?: string;
  onOpenAgent: () => void;
  listening: boolean;
  /** Empieza o termina el dictado. */
  onMic: () => void;
  /** Con el cuadro vacío, el botón de enviar abre el modo de voz (P34). */
  /** `web`: el globo estaba encendido al abrir el orbe. */
  onVoiceMode: (web: boolean) => void;
  /** El orbe no se ve (otra pantalla o el modo de voz encima): no se dibuja. */
  orbPaused?: boolean;
  /** Indicador junto al micrófono (la memoria usada). */
  meter?: ReactNode;
  /** Visión (P77): abre el selector de imágenes (la pantalla avisa si algo falla); null si se cancela. */
  onPickImage?: () => Promise<PickedImage | null>;
  /** Visión: envía la imagen con la pregunta escrita (puede ir vacía). */
  onSendImage?: (image: PickedImage, text: string, ocr: boolean) => void;
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  const look = useGlass();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ borderRadius: 999, backgroundColor: look.chip, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
      <T size={12} weight="semibold">{label}</T>
    </Pressable>
  );
}

export function Composer({ queueKey = 'nuevo', busy, onSend, onStop, onOpenAgent, listening, onMic, onVoiceMode, orbPaused, onSendImage, meter }: Props) {
  const theme = useTheme();
  const pal = usePalette();
  const look = useGlass();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [web, setWeb] = useState(false);
  const [cloud, setCloud] = useState(false);
  const settings = useSettings();
  const model = modelById(activeModelId(settings));
  const mode = modeById(settings.mode);
  const deep = settings.deep;
  const [image, setImage] = useState<PickedImage | null>(null);
  const [ocr, setOcr] = useState(false);
  // Una imagen compartida desde otra app («Compartir → PyroHorns») entra como adjunto; no se envía sola.
  const shared = useIncoming((s) => s.image);
  useEffect(() => {
    // Solo el chat que se ve la recoge: si no, la tomaba un chat de debajo y la pantalla nueva quedaba vacía (compilación 244).
    if (!shared || orbPaused) return;
    setImage(shared);
    setOcr(false);
    useIncoming.getState().setImage(null);
  }, [shared, orbPaused]);
  const draft = useIncoming((s) => s.draft);
  useEffect(() => {
    if (!draft || orbPaused) return;
    setText((t) => (t.trim() ? `${t.trimEnd()}\n${draft}` : draft));
    useIncoming.getState().setDraft(null);
  }, [draft, orbPaused]);
  // Mientras trabaja, lo que se escribe no se pierde: queda en la lista de espera y sale solo, en orden.
  const [editing, setEditing] = useState<string | null>(null);
  const canSend = (text.trim().length > 0 || !!image) && !busy;
  const canQueue = busy && text.trim().length > 0 && !image;
  const voiceEntry = !desktop && !busy && !text.trim() && !image;
  // Lo dictado con el micrófono entra en el cuadro para revisarlo antes de enviar.
  const dictated = useEngine((s) => s.dictated);
  const transcribing = useEngine((s) => s.transcribing);
  const [spoken, setSpoken] = useState<{ heard?: string } | null>(null);
  useEffect(() => {
    if (!dictated) return;
    setText((t) => (t.trim() ? `${t.trimEnd()} ${dictated.text}` : dictated.text));
    setSpoken(dictated.heard ? { heard: dictated.heard } : {});
    useEngine.getState().setDictated(null);
  }, [dictated]);
  // «@» abre el menú de comandos; al elegir uno se escribe «@comando » y lo que sigue es su argumento.
  const at = text.match(/(?:^|\s)@(\p{L}*)$/u);
  const suggestions = at ? COMMANDS.filter((c) => c.id.startsWith(at[1]!.toLowerCase())) : [];
  const pickCommand = (id: string) => setText(text.replace(/@\p{L}*$/u, `@${id} `));

  // Con «@dibuja» a la vista se elige con qué modelo se dibuja (se recuerda; también en Modelos → «Generar imágenes»).
  const drawing = /^\s*@(?:dibuja|dibujar|imagen)(?!\p{L})/iu.test(text);
  // Los instalados solo se miran en el disco cuando hacen falta (con «@dibuja» o con el menú «@» ofreciéndolo), no en cada tecla.
  const offersDraw = suggestions.some((c) => c.id === 'dibuja');
  const imageProfiles = useMemo(
    () => (drawing || offersDraw ? availableProfiles((id) => !!locateModel(modelById(id).file)) : []),
    [drawing, offersDraw],
  );
  const pickDrawer = (profileId: string) => {
    useSettings.getState().setImageProfileId(profileId);
    pickCommand('dibuja');
  };
  const imageProfileId = useSettings((s) => s.imageProfileId);
  const tools = useSettings((s) => s.tools);
  const useDocs = useSettings((s) => s.useDocs);
  const docCount = useChat((s) => s.docs.filter((d) => d.active).length);
  const [pickingTools, setPickingTools] = useState(false);
  const [more, setMore] = useState(false);
  const [pickingLibs, setPickingLibs] = useState(false);
  const scope = useSettings((s) => s.ragLibraries);
  const allDocs = useChat((s) => s.docs);
  const libraries = useMemo(() => [...new Set(allDocs.map((d) => d.library ?? ''))], [allDocs]);
  const toggleLibrary = (name: string) => {
    const current = scope ?? libraries;
    const next = current.includes(name) ? current.filter((l) => l !== name) : [...current, name];
    useSettings.getState().setRagLibraries(next.length >= libraries.length ? null : next);
  };

  const submit = () => {
    if (canQueue) {
      const queue = useQueue.getState();
      if (!(editing && queue.update(queueKey, editing, text.trim()))) queue.add(queueKey, { text: text.trim(), web, cloud });
      setEditing(null);
      setText('');
      setSpoken(null);
      setWeb(false);
      setCloud(false);
      return;
    }
    if (!canSend) return;
    useQueue.getState().pause(queueKey, false);
    if (image && onSendImage) {
      onSendImage(image, text.trim(), ocr);
      setImage(null);
      setOcr(false);
      setText('');
      setSpoken(null);
      return;
    }
    tapFeedback();
    onSend(text.trim(), web, cloud, spoken);
    setText('');
    setSpoken(null);
    setWeb(false); // se elige en cada mensaje
    setCloud(false);
  };

  const pickWithAlert = async (pick: () => Promise<PickedImage | null>) => {
    try {
      const picked = await pick();
      if (picked) setImage(picked);
    } catch (e) {
      Alert.alert('No se pudo adjuntar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };

  return (
    <Glass unclipped style={{ margin: 8, marginTop: 2, borderRadius: 28, padding: 10, gap: 6, boxShadow: '0 8px 28px rgba(255,60,40,0.10), 0 2px 8px rgba(0,0,0,0.25)' }}>
      <QueueList
        queueKey={queueKey}
        onEdit={(q) => {
          setEditing(q.id);
          setText(q.text);
        }}
      />
      {/* Al instante tras cortar, donde irá la frase (P36). */}
      {transcribing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Orb size={12} active />
          <T size={14} tone="muted">
            Pasando tu voz a texto…
          </T>
        </View>
      ) : null}
      <TextInput
        value={text}
        onChangeText={(t) => {
          setText(t);
          if (!t.trim()) setSpoken(null); // borrado: lo dictado ya no cuenta
        }}
        placeholder={web ? 'Buscar en internet y preguntar…' : 'Pregunta lo que quieras…'}
        placeholderTextColor={pal.muted}
        multiline
        onSubmitEditing={submit}
        submitBehavior="blurAndSubmit"
        onKeyPress={(e) => {
          // Web: Enter envía, Shift+Enter salta de línea.
          const ne = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
          if (ne.key === 'Enter' && !ne.shiftKey) {
            (e as unknown as { preventDefault?: () => void }).preventDefault?.();
            submit();
          }
        }}
        style={{
          color: pal.text,
          fontFamily: fonts.ui,
          fontSize: 16,
          maxHeight: 140,
          minHeight: 24,
          padding: 0,
          // Solo en la web: en Android React Native avisa en cada arranque («Could not parse OutlineStyle:none»).
          ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
        } as object}
        accessibilityLabel="Mensaje"
      />
      {image ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={{ uri: `file://${image.path}` }} style={{ width: 56, height: 56, borderRadius: 14 }} accessibilityLabel="Imagen adjunta" />
          <T size={12} tone="muted" numberOfLines={2} style={{ flex: 1 }}>
            {image.name}
            {'\n'}{ocr ? 'Se transcribirá el texto de la imagen.' : 'Escribe qué quieres saber o envíala sin texto para que la describa.'}
          </T>
          {/* P89: las dos opciones a la vista, como en Archivos («Describir» / «Transcribir texto»). */}
          {([['Describir', false], ['Transcribir', true]] as const).map(([label, value]) => (
            <Pressable
              key={label}
              onPress={() => setOcr(value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: ocr === value }}
              accessibilityLabel={value ? 'Transcribir el texto de la imagen' : 'Describir la imagen'}
              style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: ocr === value ? pal.text : look.chip }}
            >
              <T size={12} weight="semibold" style={ocr === value ? { color: pal.bg } : undefined}>
                {label}
              </T>
            </Pressable>
          ))}
          <Pressable onPress={() => { setImage(null); setOcr(false); }} accessibilityRole="button" accessibilityLabel="Quitar la imagen" style={{ padding: 8 }}>
            <Icon name="close" size={18} color={pal.muted} />
          </Pressable>
        </View>
      ) : null}
      {drawing && imageProfiles.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <T size={12} tone="muted">
            Dibujar con:
          </T>
          {imageProfiles.map((p) => {
            const on = chosenProfile(imageProfiles, imageProfileId)?.id === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => useSettings.getState().setImageProfileId(p.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Dibujar con ${p.label}`}
                style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: on ? pal.text : look.chip }}
              >
                <T size={12} weight="semibold" style={on ? { color: pal.bg } : undefined}>
                  {p.label}
                </T>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {pickingTools ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {PERMISSIONS.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => {
                useSettings.getState().setTools(p.id);
                setPickingTools(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: tools === p.id }}
              accessibilityLabel={`${p.label}: ${p.hint}`}
              style={{ borderRadius: 14, borderWidth: 1, borderColor: tools === p.id ? pal.ink : pal.line, backgroundColor: look.chip, paddingHorizontal: 10, paddingVertical: 6 }}
            >
              <T size={12} weight="semibold">{p.label}</T>
              <T size={11} tone="muted">{p.hint}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      {/* Lo encendido desde «+» queda a la vista; se apaga tocándolo. */}
      {tools !== 'off' || (useDocs && docCount) ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {tools !== 'off' ? <Chip label={`🛠 ${PERMISSIONS.find((p) => p.id === tools)!.label} ✕`} onPress={() => useSettings.getState().setTools('off')} /> : null}
          {useDocs && docCount ? <Chip label={`📄 Documentos (${docCount}) ✕`} onPress={() => useSettings.getState().setUseDocs(false)} /> : null}
        </View>
      ) : null}
      <Modal visible={more} transparent animationType="fade" onRequestClose={() => { setMore(false); setPickingLibs(false); }}>
        <Pressable style={{ flex: 1 }} onPress={() => { setMore(false); setPickingLibs(false); }} accessibilityLabel="Cerrar el menú">
          <View style={{ position: 'absolute', left: 10, bottom: insets.bottom + 54, minWidth: 190, borderRadius: 18, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line, paddingVertical: 6 }}>
            {Platform.OS !== 'web' ? (
              [
                { emoji: '📄', label: 'Archivo', run: () => pickWithAlert(pickImage) },
                { emoji: '📷', label: 'Cámara', run: () => pickWithAlert(takePhoto) },
                { emoji: '🖼️', label: 'Galería', run: () => pickWithAlert(pickGallery) },
              ].map((o) => (
                <Pressable key={o.label} onPress={() => { setMore(false); void o.run(); }} accessibilityRole="button" accessibilityLabel={o.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 }}>
                  <T size={20}>{o.emoji}</T>
                  <T size={16}>{o.label}</T>
                </Pressable>
              ))
            ) : null}
            <View style={{ height: 1, backgroundColor: pal.line, marginHorizontal: 12, marginVertical: 2 }} />
            <Pressable onPress={() => { setMore(false); setText((t) => `@dibuja ${t}`); }} accessibilityRole="button" accessibilityLabel="Dibujar" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 }}>
              <T size={20}>🎨</T>
              <T size={16}>Dibujar</T>
            </Pressable>
            <Pressable
              onPress={() => { setMore(false); if (docCount) useSettings.getState().setUseDocs(!useDocs); else router.push('/documentos'); }}
              accessibilityRole="button"
              accessibilityLabel={docCount ? 'Documentos' : 'Añadir documentos'}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 }}
            >
              <T size={20}>📄</T>
              <T size={16}>{docCount ? `Documentos: ${useDocs ? 'sí' : 'no'}` : 'Añadir documentos'}</T>
            </Pressable>
            <Pressable onPress={() => { setMore(false); setPickingTools(true); }} accessibilityRole="button" accessibilityLabel="Herramientas" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 }}>
              <T size={20}>🛠</T>
              <T size={16}>Herramientas</T>
            </Pressable>
            {libraries.length ? (
              <Pressable onPress={() => { setMore(false); setPickingLibs((v) => !v); }} accessibilityRole="button" accessibilityLabel="Bibliotecas" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 }}>
                <T size={20}>📚</T>
                <T size={16}>{`Bibliotecas: ${scope === null ? 'todas' : scope.length}`}</T>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>
      {pickingLibs ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={`${scope === null ? '✓ ' : ''}Todas`} onPress={() => useSettings.getState().setRagLibraries(null)} />
          {libraries.map((l) => (
            <Chip key={l || 'sueltos'} label={`${(scope ?? libraries).includes(l) && scope !== null ? '✓ ' : ''}${l || 'Sueltos'}`} onPress={() => toggleLibrary(l)} />
          ))}
        </View>
      ) : null}
      {scope !== null && useDocs ? (
        <Chip label={`📚 Buscando solo en: ${scope.map((l) => l || 'Sueltos').join(', ') || 'ninguna'} ✕`} onPress={() => useSettings.getState().setRagLibraries(null)} />
      ) : null}
      {suggestions.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {suggestions.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => pickCommand(c.id)}
              accessibilityRole="button"
              accessibilityLabel={`Comando ${c.id}: ${c.hint}`}
              style={() => ({ borderRadius: 999, borderWidth: 1, borderColor: pal.line, backgroundColor: look.chip, paddingHorizontal: 12, paddingVertical: 6 })}
            >
              <T size={13} weight="semibold">{`@${c.id}`}</T>
              <T size={11} tone="muted">{c.hint}</T>
            </Pressable>
          ))}
          {offersDraw && imageProfiles.length > 1
            ? imageProfiles.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => pickDrawer(p.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Dibujar con ${p.label}`}
                  style={() => ({ borderRadius: 999, borderWidth: 1, borderColor: pal.line, backgroundColor: look.chip, paddingHorizontal: 12, paddingVertical: 6 })}
                >
                  <T size={13} weight="semibold">{`@dibuja · ${p.short}`}</T>
                  <T size={11} tone="muted">{p.label}</T>
                </Pressable>
              ))
            : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            setMore((v) => !v);
            setPickingTools(false);
            setPickingLibs(false);
          }}
          accessibilityRole="button"
          accessibilityLabel="Archivo, cámara, galería y más"
          accessibilityState={{ expanded: more }}
          hitSlop={6}
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: look.chip }}
        >
          <Icon name={more ? 'close' : 'plus'} size={20} />
        </Pressable>
        <Pressable
          onPress={onOpenAgent}
          accessibilityRole="button"
          accessibilityLabel="Elegir modo y modelo"
          style={({ pressed }) => ({
            flexShrink: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: look.chip,
            borderRadius: 999,
            paddingHorizontal: 12,
            paddingVertical: 7,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <T size={13} weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
            {mode.label} · {model.name}
          </T>
        </Pressable>
        <Pressable
          onPress={settings.toggleDeep}
          accessibilityRole="switch"
          accessibilityState={{ checked: deep }}
          accessibilityLabel="Profundo: razonamiento y más contexto"
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <ColorTile name="deep" size={34} on={deep} />
        </Pressable>
        {/* En el visor web el navegador impide la consulta (CORS). */}
        {Platform.OS !== 'web' ? (
          <Pressable
            onPress={() => setWeb((v) => !v)}
            accessibilityRole="switch"
            accessibilityState={{ checked: web }}
            accessibilityLabel="Buscar en internet con DuckDuckGo"
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <ColorTile name="web" size={34} on={!!web} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }} />
        {meter}
        {desktop ? null : <Pressable
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Terminar de dictar' : 'Dictar por voz'}
          accessibilityState={{ selected: listening }}
          onPress={onMic}
          style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? look.chip : 'transparent' }}
        >
          {listening ? <Icon name="stop" size={20} plasma /> : <ColorTile name="mic" size={34} />}
        </Pressable>}
        <Pressable
          onPress={
            busy
              ? canQueue
                ? submit
                : onStop
              : voiceEntry
                ? () => {
                    onVoiceMode(web);
                    setWeb(false); // sigue encendido dentro del modo de voz
                  }
                : submit
          }
          accessibilityRole="button"
          accessibilityLabel={busy ? (canQueue ? 'Poner en la lista de espera' : 'Detener') : voiceEntry ? 'Modo de voz' : 'Enviar'}
          // P10: el botón se ve de 40 dp, pero se toca en 48 dp (mínimo recomendado por Android).
          hitSlop={voiceEntry ? undefined : 4}
          // Con el orbe, el botón mide lo mismo que él (58) y los márgenes negativos devuelven la fila a 40: antes el orbe vivía
          // en una caja de 40 y Android recortaba su borde derecho e inferior (P50).
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.93 : 1 }], ...(voiceEntry ? { margin: -9 } : null) })}
        >
          {voiceEntry ? (
            // Tapado (modo de voz u otra pantalla) no se monta: crear y destruir su superficie en ese momento coincidía con la
            // desaparición del orbe grande.
            orbPaused ? <View style={{ width: 58, height: 58 }} /> : <SiriOrb size={58} state="idle" />
          ) : (
            <PlasmaGradient
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: `0 4px 18px ${pal.glow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
              }}
            >
              <Icon name={busy && !canQueue ? 'stop' : 'up'} size={20} color={theme.onPlasma} strokeWidth={2.4} />
            </PlasmaGradient>
          )}
        </Pressable>
      </View>
    </Glass>
  );
}
