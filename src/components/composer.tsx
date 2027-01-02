import { PendingThumb } from '@/components/attachment-thumbs';
import { tapFeedback } from '@/lib/haptic';
import { desktop } from '@/lib/desktop';
import { useChat } from '@/store/chat';
import { router } from 'expo-router';
import { PERMISSIONS } from '@/lib/tools';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Keyboard, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { modeById } from '@/data/agents';
import { modelById } from '@/data/models';
import { COMMANDS } from '@/lib/assistant/intents';
import { availableProfiles, chosenProfile } from '@/lib/imagegen';
import { locateModel } from '@/lib/native';
import { splitPicked } from '@/lib/attachments';
import { addFiles } from '@/lib/doc-index';
import { pickDocuments } from '@/lib/pick';
import { cacheImage, CHAT_DOCS_LIBRARY, discardImage, pickGalleryMany, takePhoto } from '@/lib/vision-pick';
import { File } from 'expo-file-system';
import type { PickedImage } from '@/lib/vision-pick';
import { useIncoming } from '@/store/incoming';
import { useQueue } from '@/store/queue';
import { useEngine } from '@/store/engine';
import { useSettings } from '@/store/settings';
import { usePalette, useTheme } from '@/theme/use-palette';
import { QueueList } from './queue-list';
import { AddButton, AttachMenu, ComposerShell, MicButton, SendButton, useComposerInput } from './composer-parts';
import { useGlass } from './glass';
import { ColorTile, Icon } from './icons';
import { Orb } from './orb';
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
  onSendImage?: (images: PickedImage[], text: string, ocr: boolean) => void;
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  const look = useGlass();
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ borderRadius: 999, backgroundColor: look.chip, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
      <T size={12} weight="semibold">{label}</T>
    </Pressable>
  );
}

export function Composer({ queueKey = 'nuevo', busy, onSend, onStop, onOpenAgent, listening, onMic, onVoiceMode, orbPaused, onSendImage, meter }: Props) {
  const input = useComposerInput();
  const pal = usePalette();
  const look = useGlass();
  const theme = useTheme();
  const [text, setText] = useState('');
  const [web, setWeb] = useState(false);
  const [cloud, setCloud] = useState(false);
  const settings = useSettings();
  const mode = modeById(settings.mode);
  const deep = settings.deep;
  const [images, setImages] = useState<PickedImage[]>([]);
  const [ocr, setOcr] = useState(false);
  // Una imagen compartida desde otra app («Compartir → PyroHorns») entra como adjunto; no se envía sola.
  const shared = useIncoming((s) => s.image);
  useEffect(() => {
    // Solo el chat que se ve la recoge: si no, la tomaba un chat de debajo y la pantalla nueva quedaba vacía (compilación 244).
    if (!shared || orbPaused) return;
    setImages((list) => [...list, shared]);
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
  const canSend = (text.trim().length > 0 || images.length > 0) && !busy;
  const canQueue = busy && text.trim().length > 0 && images.length === 0;
  const voiceEntry = !desktop && !busy && !text.trim() && images.length === 0;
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

  // Enviar mientras se graba o se pasa a texto: se corta la grabación y se espera lo dictado, para que salga con la imagen.
  const [waitVoice, setWaitVoice] = useState(false);
  useEffect(() => {
    if (!waitVoice || listening || transcribing || dictated) return;
    // Un momento de gracia: lo dictado llega justo al terminar. Si no llega (no se oyó nada), se envía lo que hay.
    const t = setTimeout(() => {
      setWaitVoice(false);
      submit();
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitVoice, listening, transcribing, dictated, text, images]);

  const submit = () => {
    if (!busy && !waitVoice && (listening || transcribing)) {
      setWaitVoice(true);
      if (listening) onMic();
      return;
    }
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
    if (images.length > 0 && onSendImage) {
      onSendImage(images, text.trim(), ocr);
      setImages([]);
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

  const pickWithAlert = async (pick: () => Promise<PickedImage[]>) => {
    try {
      const picked = await pick();
      if (picked.length) setImages((list) => [...list, ...picked]);
    } catch (e) {
      Alert.alert('No se pudo adjuntar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };

  /** «Archivo»: cualquier documento. Las imágenes se adjuntan al mensaje; PDF, Word, texto… se leen y quedan en «Documentos» para que la pregunta los use. */
  const pickAnyFile = async () => {
    try {
      const chosen = await pickDocuments({ multiple: true });
      if (!chosen.length) return;
      const { images: pics, documents } = splitPicked(chosen);
      if (pics.length) {
        const copies: PickedImage[] = [];
        for (const p of pics) copies.push(await cacheImage(new File(p.uri)));
        setImages((list) => [...list, ...copies]);
      }
      if (documents.length) {
        const report = await addFiles(
          documents.map((d) => ({ name: d.name, uri: d.uri, source: `${d.name}|${d.size}|${d.modified}`, stamp: `${d.size}:${d.modified}` })),
          CHAT_DOCS_LIBRARY,
          () => {},
          () => false,
        );
        const settings = useSettings.getState();
        settings.setUseDocs(true);
        const scoped = settings.ragLibraries;
        if (scoped !== null && !scoped.includes(CHAT_DOCS_LIBRARY)) settings.setRagLibraries([...scoped, CHAT_DOCS_LIBRARY]);
        const bad = [...(report.unsupported ? [`${report.unsupported} con formato no admitido`] : []), ...report.failed];
        Alert.alert(report.added ? 'Documento listo' : 'Documentos', `${report.added ? `${report.added} añadido(s): tu pregunta los usará.` : 'No se añadió ninguno nuevo.'}${bad.length ? `\n\n${bad.slice(0, 4).join('\n')}` : ''}`);
      }
    } catch (e) {
      Alert.alert('No se pudo adjuntar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };

  return (
    <ComposerShell>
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
        style={input}
        accessibilityLabel="Mensaje"
      />
      {images.length > 0 ? (
        <View style={{ gap: 6 }}>
          {/* P116: el texto ocupa su propia línea y las opciones van debajo (en una columna angosta se comprimía el nombre). */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <T size={12} tone="muted" style={{ width: '100%' }}>
              {images.length === 1 ? images[0]!.name : `${images.length} imágenes · toca una para verla · ✕ para quitarla`}
              {'\n'}{ocr ? 'Se transcribirá el texto.' : 'Escribe qué quieres saber o envíalas sin texto para que las describa.'}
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
            <Pressable hitSlop={8} onPress={() => { images.forEach((i) => discardImage(i.path)); setImages([]); setOcr(false); }} accessibilityRole="button" accessibilityLabel="Quitar todas las imágenes" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" size={18} color={pal.muted} />
            </Pressable>
          </View>
          {/* Una sola fila que se desliza: con muchas imágenes la caja de escribir sigue a la vista. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 64, flexGrow: 0 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            {images.map((im, i) => (
              <PendingThumb key={`${im.path}-${i}`} url={`file://${im.path}`} name={im.name} size={56} image onRemove={() => { discardImage(im.path); setImages((list) => list.filter((_, j) => j !== i)); }} />
            ))}
          </ScrollView>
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
      <AttachMenu
        visible={more}
        onClose={() => setMore(false)}
        options={[
          ...(Platform.OS !== 'web'
            ? [
                { emoji: '📄', label: 'Archivo', run: () => void pickAnyFile() },
                { emoji: '📷', label: 'Cámara', run: () => void pickWithAlert(async () => { const shot = await takePhoto(); return shot ? [shot] : []; }) },
                { emoji: '🖼️', label: 'Galería', run: () => void pickWithAlert(pickGalleryMany) },
                null,
              ]
            : []),
          { emoji: '📷', label: 'Escanear documento', run: () => router.push('/escaner') },
          { emoji: '🎨', label: 'Dibujar', run: () => setText((t) => `@dibuja ${t}`) },
          { emoji: '📚', label: docCount ? `Documentos: ${useDocs ? 'sí' : 'no'}` : 'Añadir documentos', run: () => (docCount ? useSettings.getState().setUseDocs(!useDocs) : router.push('/documentos')) },
          { emoji: '🛠', label: 'Herramientas', run: () => setPickingTools(true) },
          ...(libraries.length ? [{ emoji: '🗂️', label: `Bibliotecas: ${scope === null ? 'todas' : scope.length}`, run: () => setPickingLibs((v) => !v) }] : []),
        ]}
      />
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
        <AddButton
          open={more}
          onPress={() => {
            Keyboard.dismiss();
            setMore((v) => !v);
            setPickingTools(false);
            setPickingLibs(false);
          }}
        />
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
          {/* Modo arriba y modelo abajo: en una sola línea el nombre del modelo salía cortado («LFM3 1…»). */}
          {/* El modelo ya está en el chip de la cabecera: aquí solo el modo (P097, piloto Chat). */}
          <View style={{ flexShrink: 1 }}>
            <T size={13} weight="medium" numberOfLines={1} maxScale={1.3}>{mode.label}</T>
          </View>
          <T size={11} tone="muted">▾</T>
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
        {desktop ? null : <MicButton listening={listening} onPress={onMic} />}
        {voiceEntry ? (
          <Pressable
            onPress={() => {
              onVoiceMode(web);
              setWeb(false); // sigue encendido dentro del modo de voz
            }}
            accessibilityRole="button"
            accessibilityLabel="Modo de voz"
            // El botón mide lo mismo que el orbe (58) y los márgenes negativos devuelven la fila a 40: antes el orbe vivía en
            // una caja de 40 y Android recortaba su borde derecho e inferior (P50).
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.93 : 1 }], margin: -9 })}
          >
            {/* Tapado (modo de voz u otra pantalla) no se monta: crear y destruir su superficie en ese momento coincidía con la desaparición del orbe grande. */}
            {orbPaused ? <View style={{ width: 58, height: 58, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: look.chip, borderWidth: 1, borderColor: pal.line }} /></View> : (
              <View style={{ width: 58, height: 58, alignItems: 'center', justifyContent: 'center' }}>
                {/* Base sólida del color de la marca, debajo del degradado: en algunos arranques el degradado no llegaba a pintarse y el
                    botón quedaba invisible, con su hueco a la derecha del micrófono (probadores Malik y Sofía). */}
                <View style={{ position: 'absolute', width: 40.6, height: 40.6, borderRadius: 20.3, backgroundColor: theme.colors[0] }} />
                <SiriOrb size={58} state="idle" />
                {/* P116: un icono de ondas para que se sepa qué hace (antes era solo un orbe). */}
                <View pointerEvents="none" style={{ position: 'absolute' }}>
                  <Icon name="wave" size={18} color="#fff" />
                </View>
              </View>
            )}
          </Pressable>
        ) : (
          <SendButton icon={busy && !canQueue ? 'stop' : 'up'} label={busy ? (canQueue ? 'Poner en la lista de espera' : 'Detener') : 'Enviar'} onPress={busy && !canQueue ? onStop : submit} />
        )}
      </View>
    </ComposerShell>
  );
}
