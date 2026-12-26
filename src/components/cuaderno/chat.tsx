/** Chat de un cuaderno (como el de NotebookLM): responde solo con tus fuentes, cita [1] [2] y deja ver el fragmento de cada cita. */
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { ComposerShell, SendButton, useComposerInput } from '@/components/composer-parts';
import { Action, ReplyActions, TimeStamp, useCopy } from '@/components/message-actions';
import { usePalette } from '@/theme/use-palette';
import { chatPrompt, followUpPrompt, LENGTHS, overviewPrompt, parseOverview, parseQuestions, pieces, STYLES, answered, webPassages, type Length, type Passage, type Style } from '@/lib/cuaderno';
import { searchDuckDuckGo } from '@/lib/web-search';
import { embedModelPath, searchLibrary } from '@/lib/doc-index';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact, pickContext } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { stopSpeaking } from '@/lib/voice/speak';
import { chunksOfDoc, uid, useChat } from '@/store/chat';
import { bookOf, useCuadernos, type Msg } from '@/store/cuadernos';
import { router } from 'expo-router';
import { Spinner } from '@/components/spinner';

/** Marca del conjunto de fuentes encendidas: si cambia, el resumen guardado ya no es de lo que hay ahora. */
const keyOf = (docs: { id: string; chunks: number }[]) => docs.map((d) => `${d.id}:${d.chunks}`).sort().join('|');

export function NotebookChat({ library, name, extra }: { library: string; name: string; extra?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const pal = usePalette();
  const input = useComposerInput();
  const copy = useCopy();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const docs = useChat((s) => s.docs);
  const books = useCuadernos((s) => s.books);
  const book = bookOf(books, library);
  const active = useMemo(() => docs.filter((d) => (d.library ?? '') === library && d.scope === 'notebook' && d.active), [docs, library]);
  const key = keyOf(active);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState<'chat' | 'overview' | 'followup' | null>(null);
  const [live, setLive] = useState('');
  const [open, setOpen] = useState<{ id: string; n: number } | null>(null);
  const [ideas, setIdeas] = useState<{ id: string; list: string[] } | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => (stop.current?.abort(), stopSpeaking()), []);

  const ready = () => {
    if (embedModelPath()) return true;
    Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear el primer cuaderno.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Ir', onPress: () => router.push('/biblioteca-nueva') }]);
    return false;
  };
  const put = (m: Msg) => useCuadernos.getState().patch(library, (b) => ({ chat: [...b.chat, m] }));

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy || !ready()) return;
    if (!active.length) return Alert.alert('Sin fuentes', 'Enciende al menos una fuente en la pestaña Fuentes.');
    setQuestion('');
    setBusy('chat');
    setLive('');
    setIdeas(null);
    const control = new AbortController();
    stop.current = control;
    const history = book.chat.slice(-4).map((m) => ({ role: m.role, content: m.text.slice(0, 600) }));
    put({ id: uid(), role: 'user', text: q, at: Date.now() });
    try {
      // Las fuentes en «solo la guía» no se buscan: entran con su resumen y las ideas que se les sacó.
      const guided = active.filter((d) => book.levels[d.id] === 'guia');
      const found = await searchLibrary(library, q, 5, true, new Set(guided.map((d) => d.id)), 'notebook');
      const passages: Passage[] = found.map((f) => ({ doc: f.doc, text: f.text }));
      for (const d of guided) {
        const g = book.guides[d.id];
        const ideas = (book.insights[d.id] ?? []).map((i) => i.text).join(' ');
        if (g || ideas) passages.push({ doc: `${d.name} (guía)`, text: [g?.summary, g?.topics.length ? `Temas: ${g.topics.join(', ')}.` : '', ideas].filter(Boolean).join(' ') });
      }
      // Modo Web: también se busca en internet y se cita la página.
      if (book.web) {
        try {
          passages.push(...webPassages(await searchDuckDuckGo(q, control.signal)).slice(0, 3));
        } catch (e) {
          Alert.alert('Sin internet', `${e instanceof Error ? e.message : 'No se pudo buscar en la web'} Respondo solo con tus fuentes.`);
        }
      }
      if (!passages.length) {
        put({ id: uid(), role: 'assistant', text: 'Las fuentes encendidas no tienen texto para buscar.', at: Date.now() });
        return;
      }
      const length = LENGTHS.find((l) => l.id === book.length)!;
      const raw = await longAnswer(chatPrompt(q, passages, book.style, book.length), { maxChars: length.chars, signal: control.signal, history, onText: (t) => setLive(cleanArtifact(t)) });
      if (raw === null) throw new Error('El cuaderno responde con un modelo local: elige uno en el selector del chat.');
      const answer = cleanArtifact(raw);
      if (answer) put({ id: uid(), role: 'assistant', text: answer, passages, at: Date.now() });
      else if (!control.signal.aborted) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
    } catch (e) {
      Alert.alert('No se pudo responder', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
      setLive('');
    }
  };

  const summarize = async () => {
    if (busy || !active.length) return active.length ? undefined : Alert.alert('Sin fuentes', 'Enciende al menos una fuente en la pestaña Fuentes.');
    setBusy('overview');
    const control = new AbortController();
    stop.current = control;
    try {
      const texts: string[] = [];
      for (const d of active) texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
      const raw = await longAnswer(overviewPrompt(pickContext(texts), name), { maxChars: 1800, signal: control.signal, onText: (t) => setLive(cleanArtifact(t)) });
      if (raw === null) throw new Error('El resumen lo escribe un modelo local: elige uno en el selector del chat.');
      const overview = parseOverview(cleanArtifact(raw));
      if (!overview.summary && !overview.topics.length) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
      useCuadernos.getState().patch(library, () => ({ overview: { ...overview, at: Date.now(), key } }));
    } catch (e) {
      if (!control.signal.aborted) Alert.alert('No se pudo resumir', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
      setLive('');
    }
  };

  const followUps = async (m: Msg, index: number) => {
    if (busy) return;
    setBusy('followup');
    try {
      const asked = book.chat[index - 1]?.text ?? '';
      const raw = await longAnswer(followUpPrompt(asked, m.text), { maxChars: 500 });
      setIdeas({ id: m.id, list: parseQuestions(cleanArtifact(raw ?? ''), 3) });
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  const saveNote = (m: Msg, index: number) => {
    const asked = book.chat[index - 1]?.text ?? 'Respuesta';
    const sources = m.passages?.length ? `\n\nFuentes: ${[...new Set(m.passages.map((p) => p.doc))].join(', ')}` : '';
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `${name}: ${asked.slice(0, 50)}`, text: `**${asked}**\n\n${m.text}${sources}\n\n#cuaderno`, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardada', 'Está en la pestaña Notas de este cuaderno y en tus notas.');
  };

  const overview = book.overview;
  const stale = overview && overview.key !== key;

  return (
    <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
    <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => busy === 'chat' && scroll.current?.scrollToEnd({ animated: true })}>
      <Glass raised style={{ borderRadius: 22, padding: 14, gap: 8 }}>
        <T weight="semibold">Resumen del cuaderno</T>
        {busy === 'overview' ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Spinner />
            <T size={13} style={{ flex: 1 }}>{live ? 'Escribiendo…' : 'Leyendo tus fuentes…'}</T>
          </View>
        ) : overview ? (
          <>
            <T size={14} selectable>{overview.summary}</T>
            {overview.topics.length ? <T size={12} tone="muted">{`Temas: ${overview.topics.join(' · ')}`}</T> : null}
            {overview.questions.length ? (
              <View style={{ gap: 6 }}>
                <T size={12} tone="muted">Preguntas para empezar</T>
                {overview.questions.map((q) => (
                  <Chip key={q} label={q} soft onPress={() => void send(q)} />
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row' }}>
              <Pill small label={stale ? 'Actualizar (cambiaron las fuentes)' : 'Volver a resumir'} onPress={() => void summarize()} />
            </View>
          </>
        ) : (
          <>
            <T size={13} tone="muted">Un resumen de lo que hay en tus fuentes, con sus temas y preguntas para empezar.</T>
            <View style={{ flexDirection: 'row' }}>
              <Pill small primary label="Resumir el cuaderno" icon="spark" onPress={() => void summarize()} />
            </View>
          </>
        )}
      </Glass>

      <View style={{ gap: 6 }}>
        <T size={12} tone="muted">Cómo responde</T>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip label={book.web ? '🌐 Con la web' : '🌐 Solo mis fuentes'} soft={!book.web} onPress={() => useCuadernos.getState().patch(library, (b) => ({ web: !b.web }))} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {STYLES.map((s) => (
            <Chip key={s.id} label={s.label} soft={book.style !== s.id} onPress={() => useCuadernos.getState().patch(library, () => ({ style: s.id as Style }))} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {LENGTHS.map((l) => (
            <Chip key={l.id} label={l.label} soft={book.length !== l.id} onPress={() => useCuadernos.getState().patch(library, () => ({ length: l.id as Length }))} />
          ))}
        </View>
      </View>

      {book.chat.map((m, i) => (
        <Glass key={m.id} raised={m.role === 'assistant'} style={{ borderRadius: 18, padding: 12, gap: 8, alignSelf: m.role === 'user' ? 'flex-end' : 'stretch', maxWidth: m.role === 'user' ? '88%' : '100%' }}>
          {m.role === 'user' ? (
            <>
              <T size={14} selectable>{m.text}</T>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>
                <TimeStamp at={m.at} />
                <Action icon="edit" label="Editar y reenviar" onPress={() => setQuestion(m.text)} />
                <Action icon="copy" label="Copiar mensaje" onPress={() => copy(m.text, 'Mensaje copiado')} />
              </View>
            </>
          ) : (
            <>
              <T size={14} selectable>
                {pieces(m.text, m.passages?.length ?? 0).map((p, j) =>
                  p.kind === 'text' ? (
                    p.text
                  ) : (
                    <T key={j} size={14} weight="bold" tone="ink" onPress={() => setOpen(open?.id === m.id && open.n === p.n ? null : { id: m.id, n: p.n })} accessibilityRole="button" accessibilityLabel={`Ver la fuente ${p.n}`}>{` [${p.n}] `}</T>
                  ),
                )}
              </T>
              {open?.id === m.id && m.passages?.[open.n - 1] ? (
                <Glass style={{ borderRadius: 14, padding: 10, gap: 4 }}>
                  <T size={11} tone="muted" weight="semibold">{`[${open.n}] ${m.passages[open.n - 1]!.doc}`}</T>
                  <T size={12} selectable>{m.passages[open.n - 1]!.text}</T>
                </Glass>
              ) : null}
              <ReplyActions text={m.text} at={m.at}>
                <Action icon="note" label="Guardar en notas" onPress={() => saveNote(m, i)} />
                {answered(m.text) ? <Action icon="spark" label="Preguntas siguientes" onPress={() => void followUps(m, i)} /> : null}
              </ReplyActions>
              {ideas?.id === m.id ? ideas.list.map((q) => <Chip key={q} label={q} soft onPress={() => void send(q)} />) : null}
            </>
          )}
        </Glass>
      ))}
      {busy === 'chat' ? (
        <Glass raised style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Spinner />
            <T size={13} style={{ flex: 1 }}>{live ? 'Escribiendo…' : 'Buscando en tus fuentes…'}</T>
          </View>
          {live ? <T size={14}>{live}</T> : null}
        </Glass>
      ) : null}
      {extra}
    </ScrollView>
    <View style={{ paddingBottom: insets.bottom }}>
      <ComposerShell>
        <TextInput value={question} onChangeText={setQuestion} multiline placeholder={active.length ? 'Pregunta algo sobre tus fuentes' : 'Enciende una fuente para preguntar'} placeholderTextColor={pal.muted} accessibilityLabel="Pregunta" style={input} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T size={11} tone="muted" style={{ flex: 1 }}>{`${active.length} ${active.length === 1 ? 'fuente' : 'fuentes'}${book.web ? ' + la web' : ''} · responde solo con ellas`}</T>
          {book.chat.length ? <Action icon="trash" label="Borrar la conversación" onPress={() => Alert.alert('¿Borrar la conversación?', 'Tus notas guardadas se quedan.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => useCuadernos.getState().clearChat(library) }])} /> : null}
          {busy === 'chat' ? <SendButton icon="stop" label="Detener" onPress={() => stop.current?.abort()} /> : <SendButton icon="up" label="Enviar" onPress={() => void send(question)} dim={!question.trim()} />}
        </View>
      </ComposerShell>
    </View>
    </KeyboardAvoidingView>
  );
}
