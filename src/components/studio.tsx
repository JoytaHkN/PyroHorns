import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { TileGrid } from '@/components/tiles';
import { DeckReview } from '@/components/deck-review';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { MindMap } from '@/components/mindmap';
import { T } from '@/components/text';
import { customPrompt, DUO_LENGTHS, duoPrompt, parseDuo, type DuoLength } from '@/lib/cuaderno';
import { longAnswer } from '@/lib/engine';
import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext, type ArtifactKind } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { parseOutline } from '@/lib/mindmap';
import { speakDuo, stopDuo } from '@/lib/voice/duo';
import { speakText } from '@/lib/voice/speak';
import { TextField } from '@/components/finanzas/ui';
import { chunksOfDoc, uid, useChat } from '@/store/chat';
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

/** El «estudio» de un cuaderno: el modelo local saca material para estudiar de sus fuentes. */
export function Studio({ library }: { library: string }) {
  const docs = useChat((s) => s.docs);
  const decks = useMazos((s) => s.decks);
  const [busy, setBusy] = useState<ArtifactKind | null>(null);
  const [live, setLive] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ kind: ArtifactKind; text: string } | null>(null);
  const [review, setReview] = useState(false);
  // «Audio a dos voces» y «Pídele lo que quieras» piden un dato antes de crear.
  const [panel, setPanel] = useState<'duo' | 'libre' | null>(null);
  const [duoLength, setDuoLength] = useState<DuoLength>('normal');
  const [focus, setFocus] = useState('');
  const [request, setRequest] = useState('');
  const [playing, setPlaying] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const name = library || 'Sueltos';
  const deckId = `estudio:${library}`;

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  // Al salir de la pantalla se deja de escribir.
  useEffect(() => () => (stop.current?.abort(), stopDuo()), []);

  const play = (text: string) => void speakDuo(parseDuo(text), setPlaying, () => setPlaying(null));
  const start = (kind: ArtifactKind) => (kind.id === 'duo' || kind.id === 'libre' ? setPanel(panel === kind.id ? null : kind.id) : void make(kind));
  const make = async (kind: ArtifactKind) => {
    if (busy) return;
    if (kind.id === 'libre' && request.trim().length < 5) return void Alert.alert('Falta la petición', 'Escribe qué quieres que haga con tus fuentes.');
    setPanel(null);
    stopDuo();
    setPlaying(null);
    setBusy(kind);
    setResult(null);
    setLive('');
    const control = new AbortController();
    stop.current = control;
    try {
      const texts: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === library && x.active)) texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
      if (!texts.length) throw new Error('Este cuaderno no tiene documentos encendidos.');
      const context = pickContext(texts);
      const ask = kind.id === 'duo' ? duoPrompt(context, name, duoLength, focus) : kind.id === 'libre' ? customPrompt(context, name, request) : artifactPrompt(kind, context, name);
      const raw = await longAnswer(ask, { maxChars: kind.maxTokens * 5, signal: control.signal, onText: (t) => setLive(cleanArtifact(t)) });
      if (raw === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      const text = cleanArtifact(raw);
      if (text) {
        setResult({ kind, text });
        if (kind.id === 'audio' && !control.signal.aborted) speakText(text);
        if (kind.id === 'duo' && !control.signal.aborted) play(text);
      } else if (!control.signal.aborted) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
    } catch (e) {
      Alert.alert('No se pudo crear', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  const saveNote = () => {
    if (!result) return;
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `${name}: ${result.kind.label}`, text: `${result.text}\n\n#estudio`, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardada', 'Está en Notas, con la etiqueta #estudio.');
  };
  const cards = result && ['preguntas', 'cuestionario', 'tarjetas'].includes(result.kind.id) ? parseCards(result.text) : [];
  const addCards = () => {
    const added = useMazos.getState().add(deckId, name, cards);
    Alert.alert('Mazo actualizado', `${added} tarjetas nuevas en «${name}».`);
  };

  if (review && decks[deckId]) return <DeckReview deck={decks[deckId]!} onClose={() => setReview(false)} />;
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
      ) : result ? (
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
          <T weight="semibold">{`${result.kind.emoji} ${result.kind.label} · ${name}`}</T>
          {cards.length ? (
            <Quiz key={result.text} cards={cards} />
          ) : result.kind.id === 'esquema' && parseOutline(result.text, name).children.length ? (
            <MindMap text={result.text} subject={name} />
          ) : result.kind.id === 'duo' ? (
            <View style={{ gap: 8 }}>
              {parseDuo(result.text).map((t, i) => (
                <T key={i} size={14} weight={playing === i ? 'bold' : 'regular'} tone={playing === i ? 'ink' : 'text'} selectable>{`${t.host === 0 ? 'Ana' : 'Luis'}: ${t.text}`}</T>
              ))}
            </View>
          ) : (
            <Markdown text={result.text} />
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="Guardar como nota" onPress={saveNote} />
            {cards.length ? <Chip label="Memorizar (repaso)" onPress={addCards} /> : null}
            {result.kind.id === 'duo' ? <Chip label={playing === null ? '▶ Escuchar el diálogo' : '■ Detener'} onPress={() => (playing === null ? play(result.text) : (stopDuo(), setPlaying(null)))} /> : <Chip label="🔊 Escuchar" onPress={() => speakText(result.text)} />}
            <Chip label="Crear otra cosa" soft onPress={() => setResult(null)} />
          </View>
        </Glass>
      ) : (
        <>
          <SectionLabel>¿Qué quieres crear?</SectionLabel>
          <TileGrid items={ARTIFACTS.map((a) => ({ key: a.id, emoji: a.emoji, label: a.label, hint: a.what, onPress: () => start(a) }))} />
          {panel === 'duo' ? (
            <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
              <T weight="semibold">🎙️ Audio a dos voces</T>
              <T size={12} tone="muted">Ana y Luis conversan sobre tus fuentes, como un podcast. Se escribe con el modelo del teléfono y suena con las voces del teléfono.</T>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {DUO_LENGTHS.map((l) => (
                  <Chip key={l.id} label={l.label} soft={duoLength !== l.id} onPress={() => setDuoLength(l.id)} />
                ))}
              </View>
              <TextField value={focus} onChange={setFocus} label="En qué enfocarse (opcional)" placeholder="Por ejemplo: lo más difícil para un examen" />
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label="Crear el diálogo" onPress={() => void make(ARTIFACTS.find((a) => a.id === 'duo')!)} />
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
        </>
      )}
      {decks[deckId] ? (
        <Group>
          <Item first icon="spark" title={`Repasar las tarjetas (${decks[deckId]!.cards.length})`} subtitle="Repaso espaciado" onPress={() => setReview(true)} />
        </Group>
      ) : null}
    </View>
  );
}
