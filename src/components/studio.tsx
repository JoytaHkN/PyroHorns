import { Directory } from 'expo-file-system';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { DeckReview } from '@/components/deck-review';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { MindMap } from '@/components/mindmap';
import { Chip, Pill } from '@/components/premium';
import { TileGrid } from '@/components/tiles';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { QuizPlay } from '@/components/cuaderno/quiz';
import { Presenter } from '@/components/cuaderno/slides';
import { customPrompt, DUO_LENGTHS, duoPrompt, HOSTS, parseDuo, parseQuiz, parseSlides, parseTable, tableCsv, type DuoLength } from '@/lib/cuaderno';
import { longAnswer } from '@/lib/engine';
import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext, type ArtifactKind } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { parseOutline } from '@/lib/mindmap';
import { writeInFolder } from '@/lib/respaldo-auto';
import { speakDuo, stopDuo } from '@/lib/voice/duo';
import { speakText } from '@/lib/voice/speak';
import { chunksOfDoc, uid, useChat } from '@/store/chat';
import { bookOf, useCuadernos, type StudioItem } from '@/store/cuadernos';
import { useMazos } from '@/store/mazos';

/** Preguntas con la respuesta tapada: primero la piensas y después la miras. */
function Quiz({ cards }: { cards: { q: string; a: string }[] }) {
  const [shown, setShown] = useState<number[]>([]);
  return (
    <View style={{ gap: 12 }}>
      {cards.map((card, i) => (
        <View key={i} style={{ gap: 4 }}>
          <T weight="semibold" selectable>{`${i + 1}. ${card.q}`}</T>
          {shown.includes(i) ? (
            <T selectable>{card.a}</T>
          ) : (
            <Pressable onPress={() => setShown((list) => [...list, i])} accessibilityRole="button" hitSlop={8}>
              <T size={13} tone="ink" weight="semibold">Ver respuesta</T>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const kindOf = (id: string) => ARTIFACTS.find((a) => a.id === id);
const dayLabel = (at: number) => new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });

/**
 * El «estudio» de un cuaderno (como el Studio de NotebookLM y better-vault): el modelo local saca material de las fuentes y cada
 * resultado queda guardado en una lista para volver a abrirlo.
 */
export function Studio({ library }: { library: string }) {
  const docs = useChat((s) => s.docs);
  const decks = useMazos((s) => s.decks);
  const books = useCuadernos((s) => s.books);
  const saved = bookOf(books, library).studio;
  const undo = useUndo();
  const [busy, setBusy] = useState<ArtifactKind | null>(null);
  const [live, setLive] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [presenting, setPresenting] = useState(false);
  // «Audio con presentadores» y «Pídele lo que quieras» piden datos antes de crear.
  const [panel, setPanel] = useState<'duo' | 'libre' | null>(null);
  const [duoLength, setDuoLength] = useState<DuoLength>('normal');
  const [hostCount, setHostCount] = useState(2);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState('');
  const [request, setRequest] = useState('');
  const [playing, setPlaying] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const name = library || 'Sueltos';
  const deckId = `estudio:${library}`;
  const hosts = HOSTS.slice(0, hostCount);
  const item = useMemo(() => saved.find((s) => s.id === openId) ?? null, [saved, openId]);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  // Al salir de la pantalla se deja de escribir y de hablar.
  useEffect(() => () => (stop.current?.abort(), stopDuo()), []);

  const play = (text: string) => void speakDuo(parseDuo(text, hosts), setPlaying, () => setPlaying(null), hosts.length);
  const start = (kind: ArtifactKind) => (kind.id === 'duo' || kind.id === 'libre' ? setPanel(panel === kind.id ? null : kind.id) : void make(kind));

  const make = async (kind: ArtifactKind) => {
    if (busy) return;
    if (kind.id === 'libre' && request.trim().length < 5) return void Alert.alert('Falta la petición', 'Escribe qué quieres que haga con tus fuentes.');
    setPanel(null);
    stopDuo();
    setPlaying(null);
    setBusy(kind);
    setOpenId(null);
    setLive('');
    const control = new AbortController();
    stop.current = control;
    try {
      const texts: string[] = [];
      const used: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === library && x.scope === 'notebook' && x.active)) {
        texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
        used.push(d.name);
      }
      if (!texts.length) throw new Error('Este cuaderno no tiene documentos encendidos.');
      const context = pickContext(texts);
      const ask = kind.id === 'duo' ? duoPrompt(context, name, duoLength, focus, hosts, profiles) : kind.id === 'libre' ? customPrompt(context, name, request) : artifactPrompt(kind, context, name);
      const raw = await longAnswer(ask, { maxChars: kind.maxTokens * 5, signal: control.signal, onText: (t) => setLive(cleanArtifact(t)) });
      if (raw === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      const text = cleanArtifact(raw);
      if (!text) {
        if (!control.signal.aborted) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
        return;
      }
      const made: StudioItem = { id: uid(), kind: kind.id, title: kind.id === 'libre' ? request.trim().slice(0, 60) : kind.label, text, sources: used, at: Date.now() };
      useCuadernos.getState().patch(library, (b) => ({ studio: [made, ...b.studio].slice(0, 40) }));
      setOpenId(made.id);
      if (kind.id === 'audio' && !control.signal.aborted) speakText(text);
      if (kind.id === 'duo' && !control.signal.aborted) play(text);
    } catch (e) {
      Alert.alert('No se pudo crear', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  const saveNote = (it: StudioItem) => {
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `${name}: ${it.title}`, text: `${it.text}\n\n#estudio`, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardada', 'Está en la pestaña Notas del cuaderno y en tus notas.');
  };
  const exportFile = async (it: StudioItem, ext: 'md' | 'csv') => {
    try {
      const table = ext === 'csv' ? parseTable(it.text) : null;
      const body = ext === 'csv' ? tableCsv(table!) : `# ${it.title}\n\n${it.text}\n\nFuentes: ${it.sources.join(', ')}\n`;
      const folder = await Directory.pickDirectoryAsync();
      const file = `${name} - ${it.title}.${ext}`.replace(/[\\/:*?"<>|]+/g, ' ');
      await writeInFolder(folder.uri, file, body, ext === 'csv' ? 'text/csv' : 'text/markdown');
      Alert.alert('Exportado', `«${file}» en «${folder.name}».`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) Alert.alert('No se pudo exportar', e instanceof Error ? e.message : errorSummary(e));
    }
  };
  const remove = (it: StudioItem) => {
    const book = bookOf(useCuadernos.getState().books, library);
    useCuadernos.getState().patch(library, (b) => ({ studio: b.studio.filter((s) => s.id !== it.id) }));
    setOpenId(null);
    stopDuo();
    setPlaying(null);
    undo('Material borrado', () => useCuadernos.getState().patch(library, () => ({ studio: book.studio })));
  };

  if (review && decks[deckId]) return <DeckReview deck={decks[deckId]!} onClose={() => setReview(false)} />;

  const show = (it: StudioItem) => {
    const cards = ['preguntas', 'tarjetas'].includes(it.kind) ? parseCards(it.text) : [];
    const quiz = it.kind === 'cuestionario' ? parseQuiz(it.text) : [];
    const slides = it.kind === 'presentacion' ? parseSlides(it.text) : [];
    const table = it.kind === 'tabla' ? parseTable(it.text) : null;
    const turns = it.kind === 'duo' ? parseDuo(it.text, HOSTS) : [];
    return (
      <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
        <T weight="semibold">{`${it.auto ? '🤖 ' : ''}${kindOf(it.kind)?.emoji ?? '📄'} ${it.title} · ${name}`}</T>
        {quiz.length >= 2 ? (
          <QuizPlay key={it.id} questions={quiz} />
        ) : cards.length ? (
          <Quiz key={it.id} cards={cards} />
        ) : it.kind === 'esquema' && parseOutline(it.text, name).children.length ? (
          <MindMap text={it.text} subject={name} />
        ) : turns.length ? (
          <View style={{ gap: 8 }}>
            {turns.map((t, i) => (
              <T key={i} size={14} weight={playing === i ? 'bold' : 'regular'} tone={playing === i ? 'ink' : 'text'} selectable>{`${HOSTS[t.host] ?? HOSTS[0]}: ${t.text}`}</T>
            ))}
          </View>
        ) : slides.length >= 2 ? (
          <View style={{ gap: 8 }}>
            {slides.map((s, i) => (
              <View key={i}>
                <T weight="semibold">{`${i + 1}. ${s.title}`}</T>
                {s.points.map((p, j) => (
                  <T key={j} size={13}>{`• ${p}`}</T>
                ))}
              </View>
            ))}
          </View>
        ) : (
          <Markdown text={it.text} />
        )}
        {it.sources.length ? <T size={11} tone="muted">{`Fuentes: ${it.sources.join(', ')}`}</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {slides.length >= 2 ? <Chip label="▶ Presentar" onPress={() => setPresenting(true)} /> : null}
          <Chip label="Guardar como nota" onPress={() => saveNote(it)} />
          {cards.length ? <Chip label="Memorizar (repaso)" onPress={() => Alert.alert('Mazo actualizado', `${useMazos.getState().add(deckId, name, cards)} tarjetas nuevas en «${name}».`)} /> : null}
          {quiz.length >= 2 ? <Chip label="Memorizar (repaso)" soft onPress={() => Alert.alert('Mazo actualizado', `${useMazos.getState().add(deckId, name, quiz.map((q) => ({ q: q.q, a: `${q.options[q.answer]}${q.why ? `. ${q.why}` : ''}` })))} tarjetas nuevas en «${name}».`)} /> : null}
          {it.kind === 'duo' ? <Chip label={playing === null ? '▶ Escuchar el diálogo' : '■ Detener'} onPress={() => (playing === null ? play(it.text) : (stopDuo(), setPlaying(null)))} /> : <Chip label="🔊 Escuchar" soft onPress={() => speakText(it.text)} />}
          {table ? <Chip label="Exportar CSV" soft onPress={() => void exportFile(it, 'csv')} /> : null}
          <Chip label="Exportar Markdown" soft onPress={() => void exportFile(it, 'md')} />
          <Chip label="Borrar" soft onPress={() => remove(it)} />
          <Chip label="‹ Volver" soft onPress={() => (stopDuo(), setPlaying(null), setOpenId(null))} />
        </View>
        {presenting && slides.length >= 2 ? <Presenter slides={slides} title={it.title} onClose={() => setPresenting(false)} /> : null}
      </Glass>
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {busy ? (
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ActivityIndicator />
            <T size={13} style={{ flex: 1 }}>{`${live ? 'Escribiendo' : 'Leyendo tu material'} «${busy.label}» · ${seconds} s`}</T>
            <Pill small label="Detener" onPress={() => stop.current?.abort()} />
          </View>
          {live ? busy.id === 'esquema' ? <MindMap text={live} subject={name} /> : <Markdown text={live} /> : <T size={12} tone="muted">Antes de escribir, el modelo lee unas 4.500 letras del cuaderno. En el teléfono suele tardar medio minuto o más.</T>}
        </Glass>
      ) : item ? (
        show(item)
      ) : (
        <>
          <SectionLabel>¿Qué quieres crear?</SectionLabel>
          <TileGrid items={ARTIFACTS.map((a) => ({ key: a.id, emoji: a.emoji, label: a.id === 'duo' ? 'Audio con presentadores' : a.label, hint: a.what, onPress: () => start(a) }))} />
          {panel === 'duo' ? (
            <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
              <T weight="semibold">🎙️ Audio con presentadores</T>
              <T size={12} tone="muted">Un podcast sobre tus fuentes, escrito por el modelo del teléfono y leído con las voces del teléfono. Elige cuántas voces y cómo es cada una.</T>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4].map((n) => (
                  <Chip key={n} label={`${n} ${n === 1 ? 'voz' : 'voces'}`} soft={hostCount !== n} onPress={() => setHostCount(n)} />
                ))}
              </View>
              {hosts.map((h) => (
                <TextField key={h} value={profiles[h] ?? ''} onChange={(v) => setProfiles({ ...profiles, [h]: v })} label={`${h} (personalidad, opcional)`} placeholder={h === 'Ana' ? 'curiosa y entusiasta' : h === 'Luis' ? 'técnico y calmado' : 'escéptico, hace preguntas difíciles'} />
              ))}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {DUO_LENGTHS.map((l) => (
                  <Chip key={l.id} label={l.label} soft={duoLength !== l.id} onPress={() => setDuoLength(l.id)} />
                ))}
              </View>
              <TextField value={focus} onChange={setFocus} label="En qué enfocarse (opcional)" placeholder="Por ejemplo: lo más difícil para un examen" />
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label="Crear el audio" onPress={() => void make(ARTIFACTS.find((a) => a.id === 'duo')!)} />
              </View>
            </Glass>
          ) : null}
          {panel === 'libre' ? (
            <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
              <T weight="semibold">💬 Pídele lo que quieras</T>
              <TextField value={request} onChange={setRequest} multiline label="Tu petición" placeholder="Por ejemplo: compara los dos autores en una lista de pros y contras" />
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label="Crear" onPress={() => void make(ARTIFACTS.find((a) => a.id === 'libre')!)} />
              </View>
            </Glass>
          ) : null}
          <T size={11} tone="muted">Tarda entre 1 y 2 minutos y lo escribe el modelo del teléfono: puede equivocarse, compruébalo con tu material.</T>
          {saved.length ? (
            <>
              <SectionLabel>Creado en este cuaderno</SectionLabel>
              <Group>
                {saved.map((s, i) => (
                  <Item key={s.id} first={i === 0} icon="note" title={`${kindOf(s.kind)?.emoji ?? '📄'} ${s.title}`} subtitle={`${s.auto ? 'Automático · ' : ''}${dayLabel(s.at)} · ${s.sources.length} ${s.sources.length === 1 ? 'fuente' : 'fuentes'}`} onPress={() => setOpenId(s.id)} />
                ))}
              </Group>
            </>
          ) : null}
        </>
      )}
      {decks[deckId] && !busy && !item ? (
        <Group>
          <Item first icon="spark" title={`Repasar las tarjetas (${decks[deckId]!.cards.length})`} subtitle="Repaso espaciado" onPress={() => setReview(true)} />
        </Group>
      ) : null}
    </View>
  );
}
