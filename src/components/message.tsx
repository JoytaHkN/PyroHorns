import { PreguntasCard } from './bloques-chat';
import { leerPreguntas, preguntasComoTexto } from '@/lib/bloques-chat';
import { router } from 'expo-router';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { chatImageUri } from '@/lib/chat-images';
import { ImageThumb, ThumbRow } from './attachment-thumbs';
import { filterObscuredTouches } from '@pyrohorns/llama';
import { TOOL_MARK, describeTool, type ToolCallRequest } from '@/lib/tools';
import type { ToolCall } from '@/types/chat';
import { Animated, Pressable, View } from 'react-native';
import { LOCAL_MODELS, canChat, modelById } from '@/data/models';
import { describeAction, extractActions, type Action as AssistantAction } from '@/lib/assistant/actions';
import { canUndo } from '@/lib/assistant/run';
import { chooseContact, confirmAction, dismissAction, editMessage, regenerate, revertAction, runTool, send, undoTool } from '@/lib/engine';
import { locateModel } from '@/lib/native';
import { extractOptions } from '@/lib/options';
import { usageLine } from '@/lib/stats';
import { useSeconds } from '@/lib/use-seconds';
import { waitingText, wordCount } from '@/lib/waiting';
import { useChat, type Message } from '@/store/chat';
import { useEngine } from '@/store/engine';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { Icon, type IconName } from './icons';
import { Markdown, openUrl } from './markdown';
import { ImagenesDeRespuesta } from './imagenes-respuesta';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { Action, ReplyActions, TimeStamp, useCopy } from './message-actions';
import { isOpenableUrl } from './markdown-parse';
import { FiguraSheet } from './figura-sheet';
import { sirveParaFigura } from '@/lib/figura-chat';
import { Orb } from './orb';
import { ProcessLog } from './process-log';
import { processText } from '@/lib/process-steps';
import { T } from './text';

function UserBubble({ m, convId }: { m: Message; convId: string }) {
  const copy = useCopy();
  // Una imagen mandada al modelo de visión: miniatura (ampliable) en vez de solo «📷 …».
  const photo = useMemo(() => (m.content.startsWith('📷') ? chatImageUri(m.id) : null), [m.id, m.content]);
  const text = m.content.replace(/^📷\s*/, '').replace(/^Imagen adjunta$/, '');
  // Resultado que vuelve al modelo: una línea discreta, no un mensaje tuyo.
  if (m.assist?.startsWith(TOOL_MARK))
    return (
      <T size={12} tone="muted" style={{ marginLeft: 8 }}>
        ⚙ {m.content}
      </T>
    );
  return (
    <View style={{ alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: '100%', gap: 2 }}>
      {/* La burbuja usa todo el ancho (mismos bordes que la respuesta); editar y copiar van debajo, a la derecha. */}
      <Glass sinBlur fire style={{ maxWidth: '100%', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8, boxShadow: '0 4px 16px rgba(255,90,40,0.22)' }}>
        {photo ? (
          <>
            {text ? <T selectable leading={1.47}>{text}</T> : null}
            <ThumbRow topGap={!!text}>
              <ImageThumb url={photo} name="imagen" />
            </ThumbRow>
          </>
        ) : (
          <T selectable leading={1.47}>
            {m.content}
          </T>
        )}
      </Glass>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        <Action icon="edit" label="Editar y reenviar" onPress={() => editMessage(convId, m.id)} />
        <Action icon="copy" label="Copiar mensaje" onPress={() => copy(m.content, 'Mensaje copiado')} />
        <View style={{ justifyContent: 'center' }}><TimeStamp at={m.createdAt} /></View>
      </View>
      {m.heard ? (
        <T selectable size={12} style={{ opacity: 0.6 }}>
          Oí: «{m.heard}»
        </T>
      ) : null}
    </View>
  );
}

/** Razonamiento plegado: "Pensando…" en vivo o "Pensó N s"; al tocar se despliega el texto. */
function Thinking({ m }: { m: Message }) {
  const pal = usePalette();
  const [open, setOpen] = useState(false);
  const live = m.status === 'thinking';
  const loading = useEngine((s) => s.loading) && live;
  const searching = useEngine((s) => s.searching) && live;
  const hasText = !!m.thinking?.trim();
  const seconds = useSeconds(live);
  if (!live && !m.thinkMs && !hasText) return null;
  // Mientras llega: la etapa real y, entre medias, frases que cambian (P36).
  const label = live
    ? waitingText({ searching, loading, thinkingWords: wordCount(m.thinking), writingWords: 0, seconds })
    : `Pensó ${Math.max(1, Math.round((m.thinkMs ?? 0) / 1000))} s`;
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => hasText && setOpen((v) => !v)}
        disabled={!hasText}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={hasText ? `${label}. Toca para ${open ? 'ocultar' : 'ver'} el razonamiento` : label}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
      >
        {live ? <Orb size={12} active /> : <Icon name="spark" size={15} plasma />}
        <T size={13} tone="muted">
          {label}
          {hasText ? (open ? ' · ocultar' : ' · ver') : ''}
        </T>
      </Pressable>
      {hasText && open ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: pal.line, paddingLeft: 10 }}>
          <T size={13} tone="muted" selectable leading={1.46}>
            {m.thinking}
          </T>
        </View>
      ) : null}
    </View>
  );
}

function MenuItem({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable hitSlop={8} onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <Icon name={icon} size={18} />
      <T size={14}>{label}</T>
    </Pressable>
  );
}

/** Lo que preguntó el usuario justo antes de esta respuesta (para la figura). */
function preguntaDe(convId: string, id: string): string {
  const msgs = useChat.getState().conversations.find((c) => c.id === convId)?.messages ?? [];
  const i = msgs.findIndex((x) => x.id === id);
  return i > 0 && msgs[i - 1]?.role === 'user' ? (msgs[i - 1]?.content ?? '') : '';
}

/** Compartir, copiar, 👍, 👎 y ⋮ bajo cada respuesta terminada. */
function Actions({ m, convId, isLast, footer }: { m: Message; convId: string; isLast: boolean; footer: string }) {
  const pal = usePalette();
  const [menu, setMenu] = useState(false);
  const [figura, setFigura] = useState(false);
  const copy = useCopy();
  const rate = (value: 'up' | 'down') =>
    useChat.getState().patchMessage(convId, m.id, { feedback: m.feedback === value ? null : value });
  return (
    <View style={{ gap: 4 }}>
      <ReplyActions text={m.content} at={m.createdAt}>
        <Action icon="thumbUp" label="Me gusta" on={m.feedback === 'up'} onPress={() => rate('up')} />
        <Action icon="thumbDown" label="No me gusta" on={m.feedback === 'down'} onPress={() => rate('down')} />
        <Action icon="more" label="Más opciones" on={menu} onPress={() => setMenu((v) => !v)} />
      </ReplyActions>
      {figura ? <FiguraSheet open respuesta={m.content} pregunta={preguntaDe(convId, m.id)} onClose={() => setFigura(false)} /> : null}
      {footer ? (
        <T size={11} tone="muted" numberOfLines={2} leading={1.27} style={{ marginLeft: 8 }}>
          {footer}
        </T>
      ) : null}
      {menu ? (
        <View
          style={{
            alignSelf: 'flex-start',
            minWidth: 240,
            backgroundColor: pal.surface,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: pal.line,
          }}
        >
          {/* Solo en la última: regenerar una anterior obligaría a borrar lo que vino después. */}
          {isLast ? (
            <MenuItem
              icon="refresh"
              label="Regenerar"
              onPress={() => {
                setMenu(false);
                void regenerate(convId);
              }}
            />
          ) : null}
          {m.steps?.length ? (
            <MenuItem
              icon="copy"
              label="Copiar proceso"
              onPress={() => {
                setMenu(false);
                const msgs = useChat.getState().conversations.find((c) => c.id === convId)?.messages ?? [];
                const q = msgs[msgs.findIndex((x) => x.id === m.id) - 1]?.content ?? '';
                copy(processText(m.steps!, q), 'Proceso copiado');
              }}
            />
          ) : null}
          {sirveParaFigura(m.content) ? (
            <MenuItem
              icon="box"
              label="Ver como figura isométrica"
              onPress={() => {
                setMenu(false);
                setFigura(true);
              }}
            />
          ) : null}
          <MenuItem
            icon="branch"
            label="Ramificar en un chat nuevo"
            onPress={() => {
              setMenu(false);
              useChat.getState().branch(convId, m.id);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0];

/** Páginas que devolvió la búsqueda, en el mismo orden que las citas [n]. */
function Sources({ m }: { m: Message }) {
  const sources = m.web?.sources;
  if (!sources?.length) return null;
  return (
    <View style={{ gap: 2, marginLeft: 8 }}>
      <T size={11} tone="muted" weight="semibold" selectable>
        {m.web?.engine ? `Respuesta de ${m.web.engine}` : m.web?.query ? `Se buscó en internet${m.web.via ? ` (${m.web.via})` : ''}: «${m.web.query}»` : 'Fuentes'}
      </T>
      {sources.map((s, i) => (
        <T
          key={`${i}-${s.url}`}
          size={12}
          tone="muted"
          numberOfLines={1}
          accessibilityRole="link"
          onPress={() => isOpenableUrl(s.url) && openUrl(s.url)}
          leading={1.67}
          style={{ textDecorationLine: 'underline' }}
        >
          [{i + 1}] {s.url.startsWith('doc:') ? '📄' : `${hostOf(s.url)} ·`} {s.title}
        </T>
      ))}
    </View>
  );
}

/** Respuestas posibles: al tocar una se envía como mensaje. */
function Choices({ options, convId }: { options: string[]; convId: string }) {
  const pal = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {options.map((o, i) => (
        <Pressable
          key={`${i}-${o}`}
          onPress={() => void send(o, convId)}
          accessibilityRole="button"
          accessibilityLabel={`Responder: ${o}`}
          style={({ pressed }) => ({
            alignSelf: 'flex-start',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: pal.ink,
            backgroundColor: pressed ? pal.surface2 : pal.surface,
            paddingHorizontal: 14,
            paddingVertical: 9,
          })}
        >
          <T size={14} weight="medium">
            {o}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

function CardButton({ label, onPress }: { label: string; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 7,
        backgroundColor: pressed ? pal.line : pal.surface2,
      })}
    >
      <T size={13} weight="semibold">
        {label}
      </T>
    </Pressable>
  );
}

/** Una herramienta del agente: qué pide, qué pasó y sus botones. */
function ToolCard({ call, convId, aiId }: { call: ToolCall; convId: string; aiId: string }) {
  const request = JSON.parse(call.args) as ToolCallRequest;
  return (
    <Glass sinBlur style={{ gap: 6, borderRadius: 18, padding: 12 }}>
      <T size={14} weight="semibold">
        {describeTool(request)}
      </T>
      {request.tool === 'escribir' && call.status === 'pending' ? (
        <T size={12} tone="muted" numberOfLines={8}>
          {request.content}
        </T>
      ) : null}
      {call.result ? (
        <T size={13} tone="muted" selectable numberOfLines={12}>
          {call.result}
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {call.status === 'pending' || call.status === 'error' ? (
          <>
            <CardButton label={call.status === 'error' ? 'Reintentar' : 'Hacer'} onPress={() => void runTool(convId, aiId, call.id)} />
            <CardButton label="Descartar" onPress={() => dismissAction(convId, aiId, call.id)} />
          </>
        ) : null}
        {request.tool === 'ejecutar' ? <CardButton label="Abrir la terminal" onPress={() => router.push('/terminal/debian')} /> : null}
        {call.status === 'done' && call.ref ? <CardButton label="Deshacer" onPress={() => void undoTool(convId, aiId, call.id)} /> : null}
      </View>
    </Glass>
  );
}

/** Acciones del asistente: qué se va a hacer o se hizo, con sus botones. */
export function AssistantActions({ m, convId }: { m: Message; convId: string }) {
  // S15: mientras hay algo que aprobar, se ignoran los toques que lleguen con otra app tapando la pantalla.
  const waiting = !!m.toolCalls?.some((c) => c.status === 'pending' || c.status === 'choose');
  useEffect(() => {
    if (!waiting) return;
    filterObscuredTouches(true);
    return () => filterObscuredTouches(false);
  }, [waiting]);
  if (!m.toolCalls?.some((c) => c.status)) return null;
  return (
    <View style={{ gap: 6 }}>
      {m.toolCalls.map((c) => {
        if (!c.status) return null;
        if (c.name === 'herramienta') return <ToolCard key={c.id} call={c} convId={convId} aiId={m.id} />;
        const action = JSON.parse(c.args) as AssistantAction;
        return (
          <Glass sinBlur key={c.id} style={{ gap: 6, borderRadius: 18, padding: 12 }}>
            <T size={14} weight="semibold">
              {describeAction(action)}
            </T>
            {c.result ? (
              <T size={13} tone="muted" selectable>
                {c.result}
              </T>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {c.status === 'pending' ? (
                <>
                  <CardButton label="Hacer" onPress={() => void confirmAction(convId, m.id, c.id)} />
                  <CardButton label="Descartar" onPress={() => dismissAction(convId, m.id, c.id)} />
                </>
              ) : null}
              {c.status === 'choose' ? (
                <>
                  {(c.choices ?? []).map((name, i) => (
                    <CardButton key={name} label={`${i + 1}. ${name}`} onPress={() => void chooseContact(convId, m.id, c.id, name)} />
                  ))}
                  <CardButton label="Descartar" onPress={() => dismissAction(convId, m.id, c.id)} />
                </>
              ) : null}
              {c.status === 'error' ? <CardButton label="Reintentar" onPress={() => void confirmAction(convId, m.id, c.id)} /> : null}
              {c.status === 'done' && c.ref && canUndo(action) ? (
                <CardButton label="Deshacer" onPress={() => void revertAction(convId, m.id, c.id)} />
              ) : null}
            </View>
          </Glass>
        );
      })}
    </View>
  );
}

/** La app se cerró a media respuesta (Android lo hace cuando falta memoria): se puede seguir donde quedó. */
function Interrupted({ m, convId }: { m: Message; convId: string }) {
  const bytes = m.modelId ? modelById(m.modelId).bytes : 0;
  const smaller = LOCAL_MODELS.filter((x) => canChat(x) && x.bytes < bytes && locateModel(x.file)).sort((a, b) => a.bytes - b.bytes)[0];
  const go = () => (m.content.trim() ? void send('Continúa exactamente donde quedaste, sin repetir lo anterior.', convId) : void regenerate(convId));
  return (
    <Glass sinBlur style={{ borderRadius: 18, padding: 12, gap: 8, borderColor: '#F59F00', borderWidth: 1 }}>
      <T size={13} weight="semibold">⚠️ La app se cerró mientras respondía</T>
      <T size={12} tone="muted">Suele pasar cuando el teléfono se queda sin memoria. La respuesta quedó a medias.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <CardButton label="Continuar" onPress={go} />
        {smaller ? (
          <CardButton
            label={`Seguir con ${smaller.name}`}
            onPress={() => {
              useSettings.getState().setModelOverride(smaller.id);
              go();
            }}
          />
        ) : null}
      </View>
    </Glass>
  );
}

function AiBubble({ m, convId, isLast }: { m: Message; convId: string; isLast: boolean }) {
  const live = m.status === 'thinking' || m.status === 'streaming';
  const showBody = m.status !== 'thinking' || !!m.content;
  // Los bloques de acción del asistente no se muestran como código: salen como tarjetas.
  const parsedActions = extractActions(m.content);
  const withQuestions = parsedActions.text.replace(/```(?:herramienta|tool)[\s\S]*?(?:```|$)/gi, '').trim();
  // Varias preguntas (```preguntas): tarjeta para contestar tocando en la última respuesta; en las anteriores, como lista.
  const questions = live ? null : leerPreguntas(withQuestions);
  const askable = !!questions && isLast && m.status === 'done';
  const visible = questions ? (askable ? questions.resto : [questions.resto, preguntasComoTexto(questions.preguntas)].filter(Boolean).join('\n\n')) : withQuestions;
  const { text, options, rest } = extractOptions(visible);
  // Solo la última respuesta se contesta tocando; en las anteriores las opciones quedan como lista.
  const tappable = isLast && m.status === 'done' && options.length > 0;
  const shown = tappable ? (rest ?? text) : text !== visible ? `${text}\n\n${options.map((o) => `- ${o}`).join('\n')}` : text;
  // Sin texto que mostrar (una acción, solo opciones o un bloque oculto) no se dibuja una burbuja vacía (P32-5).
  const hasText = !!shown.trim();
  const hidden = live && showBody && !hasText ? m.content.split(/\s+/).filter(Boolean).length : 0;
  const footer = [
    m.modelId ? modelById(m.modelId).name : null,
    m.status === 'done' && m.usage ? usageLine(m.usage) : null,
    m.status === 'stopped' ? 'Detenido' : m.status === 'interrupted' ? 'A medias' : null,
  ].filter(Boolean);
  return (
    <View style={{ gap: 4, alignSelf: 'stretch' }}>
      <ProcessLog steps={m.steps} live={m.status === 'thinking' || m.status === 'streaming'} />
      <Thinking m={m} />
      {live && showBody && !hasText ? (
        <T size={13} tone="muted">
          {hidden > 0 ? `Escribiendo… ${hidden} palabras` : 'Escribiendo…'}
        </T>
      ) : null}
      {showBody && hasText && (
        <Glass sinBlur style={{ borderRadius: 20, borderTopLeftRadius: 6, paddingHorizontal: 13, paddingVertical: 10 }}>
          <Markdown text={shown + (live ? ' ▍' : '')} />
        </Glass>
      )}
      {/* P116: el error de «falta el modelo» lleva directo a Modelos. */}
      {showBody && hasText && !live && /Falta el modelo/.test(shown) ? (
        <Pressable onPress={() => router.push('/models')} accessibilityRole="button" accessibilityLabel="Ir a Modelos" style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 }}>
          <T weight="semibold" size={13}>Ir a Modelos ›</T>
        </Pressable>
      ) : null}
      {showBody && hasText && !live ? <ImagenesDeRespuesta text={shown} path={SHARED_MODELS_DIR} internet /> : null}
      {showBody && <Sources m={m} />}
      {!live && parsedActions.invalid > 0 ? (
        <T size={12} tone="muted">
          No entendí una acción de la respuesta. Puedes pedirla otra vez, por ejemplo «anota la tarea…».
        </T>
      ) : null}
      {m.status === 'interrupted' && isLast ? <Interrupted m={m} convId={convId} /> : null}
      <AssistantActions m={m} convId={convId} />
      {tappable ? <Choices options={options} convId={convId} /> : null}
      {askable && questions ? <PreguntasCard preguntas={questions.preguntas} onEnviar={(t) => void send(t, convId)} /> : null}
      {live ? null : m.content ? (
        <Actions m={m} convId={convId} isLast={isLast} footer={footer.join(' · ')} />
      ) : footer.length > 0 ? (
        <T size={11} tone="muted" style={{ marginLeft: 8 }}>
          {footer.join(' · ')}
        </T>
      ) : null}
    </View>
  );
}

export const MessageBubble = memo(function MessageBubble({ m, convId, isLast }: { m: Message; convId: string; isLast: boolean }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, damping: 20, stiffness: 220, mass: 0.7, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);
  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {m.role === 'user' ? <UserBubble m={m} convId={convId} /> : <AiBubble m={m} convId={convId} isLast={isLast} />}
    </Animated.View>
  );
});
