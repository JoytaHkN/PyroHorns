import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { DeckReview } from '@/components/deck-review';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { MindMap } from '@/components/mindmap';
import { T } from '@/components/text';
import { longAnswer } from '@/lib/engine';
import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext, type ArtifactKind } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { parseOutline } from '@/lib/mindmap';
import { speakText } from '@/lib/voice/speak';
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
  useEffect(() => () => stop.current?.abort(), []);

  const make = async (kind: ArtifactKind) => {
    if (busy) return;
    setBusy(kind);
    setResult(null);
    setLive('');
    const control = new AbortController();
    stop.current = control;
    try {
      const texts: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === library && x.active)) texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
      if (!texts.length) throw new Error('Este cuaderno no tiene documentos encendidos.');
      const raw = await longAnswer(artifactPrompt(kind, pickContext(texts), name), { maxChars: kind.maxTokens * 5, signal: control.signal, onText: (t) => setLive(cleanArtifact(t)) });
      if (raw === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      const text = cleanArtifact(raw);
      if (text) {
        setResult({ kind, text });
        if (kind.id === 'audio' && !control.signal.aborted) speakText(text);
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
          ) : (
            <Markdown text={result.text} />
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="Guardar como nota" onPress={saveNote} />
            {cards.length ? <Chip label="Memorizar (repaso)" onPress={addCards} /> : null}
            <Chip label="🔊 Escuchar" onPress={() => speakText(result.text)} />
            <Chip label="Crear otra cosa" soft onPress={() => setResult(null)} />
          </View>
        </Glass>
      ) : (
        <>
          <SectionLabel>¿Qué quieres crear?</SectionLabel>
          <Group>
            {ARTIFACTS.map((a, i) => (
              <Item key={a.id} first={i === 0} icon="spark" tile={<Tile3D emoji={a.emoji} size={34} />} title={a.label} subtitle={a.what} onPress={() => void make(a)} />
            ))}
          </Group>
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
