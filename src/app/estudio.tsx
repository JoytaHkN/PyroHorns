import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { DeckReview } from '@/components/deck-review';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { longAnswer } from '@/lib/engine';
import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext, type ArtifactKind } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { speakText } from '@/lib/voice/speak';
import { chunksOfDoc, uid, useChat } from '@/store/chat';
import { useMazos } from '@/store/mazos';
import { useSettings } from '@/store/settings';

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

/** Estudio: cada biblioteca es un cuaderno del que el modelo local saca material para estudiar. */
export default function Estudio() {
  const docs = useChat((s) => s.docs);
  const decks = useMazos((s) => s.decks);
  const libraries = useMemo(() => [...new Set(docs.map((d) => d.library ?? ''))], [docs]);
  const [library, setLibrary] = useState<string | null>(null);
  const [busy, setBusy] = useState<ArtifactKind | null>(null);
  const [live, setLive] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ kind: ArtifactKind; text: string } | null>(null);
  const [review, setReview] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  // Desde una asignatura se llega con su cuaderno ya elegido.
  const asked = useLocalSearchParams<{ library?: string }>().library;
  const current = library ?? (asked !== undefined && libraries.includes(asked) ? asked : (libraries[0] ?? null));
  const name = current === '' ? 'Sueltos' : current;
  const deckId = `estudio:${current}`;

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
    if (busy || current === null) return;
    setBusy(kind);
    setResult(null);
    setLive('');
    const control = new AbortController();
    stop.current = control;
    try {
      const texts: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === current && x.active)) texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
      if (!texts.length) throw new Error('Este cuaderno no tiene documentos encendidos.');
      const raw = await longAnswer(artifactPrompt(kind, pickContext(texts), name!), { maxChars: kind.maxTokens * 5, signal: control.signal, onText: (t) => setLive(cleanArtifact(t)) });
      if (raw === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      const text = cleanArtifact(raw);
      if (text) setResult({ kind, text });
      else if (!control.signal.aborted) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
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
    const added = useMazos.getState().add(deckId, name!, cards);
    Alert.alert('Mazo actualizado', `${added} tarjetas nuevas en «${name}».`);
  };
  const askNotebook = () => {
    useSettings.getState().setRagLibraries([current ?? '']);
    useSettings.getState().setUseDocs(true);
    router.push('/chat');
  };

  return (
    <Screen>
      <BackHeader title="Estudio" subtitle="Tus documentos convertidos en material para estudiar" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {review && decks[review] ? (
          <DeckReview deck={decks[review]!} onClose={() => setReview(null)} />
        ) : !libraries.length ? (
          <>
            <T size={13} tone="muted">Un cuaderno es un grupo de documentos tuyos (apuntes, PDF, libros). Crea uno o trae un curso libre.</T>
            <Group>
              <Item first icon="plus" title="Crear un cuaderno" subtitle="Con tus archivos" onPress={() => router.push('/biblioteca-nueva')} />
              <Item icon="globe" title="Material abierto" subtitle="Cursos libres que puedes traer como cuaderno" onPress={() => router.push('/material')} />
            </Group>
          </>
        ) : (
          <>
            <SectionLabel>1 · Elige el cuaderno</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {libraries.map((l) => (
                <Chip key={l || 'sueltos'} label={`${l === current ? '✓ ' : ''}${l || 'Sueltos'}`} soft={l !== current} onPress={() => (busy ? undefined : setLibrary(l))} />
              ))}
            </View>
            {busy ? (
              <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ActivityIndicator />
                  <T size={13} style={{ flex: 1 }}>{`${live ? 'Escribiendo' : 'Leyendo tu material'} «${busy.label}» · ${seconds} s`}</T>
                  <Pill small label="Detener" onPress={() => stop.current?.abort()} />
                </View>
                {live ? <Markdown text={live} /> : <T size={12} tone="muted">Antes de escribir, el modelo lee unas 4.500 letras del cuaderno. En el teléfono suele tardar medio minuto o más.</T>}
              </Glass>
            ) : result ? (
              <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
                <T weight="semibold">{`${result.kind.emoji} ${result.kind.label} · ${name}`}</T>
                {cards.length ? <Quiz key={result.text} cards={cards} /> : <Markdown text={result.text} />}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label="Guardar como nota" onPress={saveNote} />
                  {cards.length ? <Chip label="Memorizar (repaso)" onPress={addCards} /> : null}
                  <Chip label="🔊 Escuchar" onPress={() => speakText(result.text)} />
                  <Chip label="Crear otra cosa" soft onPress={() => setResult(null)} />
                </View>
              </Glass>
            ) : (
              <>
                <SectionLabel>2 · ¿Qué quieres crear?</SectionLabel>
                <Group>
                  {ARTIFACTS.map((a, i) => (
                    <Item key={a.id} first={i === 0} icon="spark" tile={<Tile3D emoji={a.emoji} size={34} />} title={a.label} subtitle={a.what} onPress={() => void make(a)} />
                  ))}
                </Group>
                <T size={11} tone="muted">Tarda entre 1 y 2 minutos y lo escribe el modelo del teléfono: puede equivocarse, compruébalo con tu material.</T>
              </>
            )}
            <SectionLabel>También</SectionLabel>
            <Group>
              <Item first icon="chat" title="Preguntarle al cuaderno" subtitle="Abre el chat buscando solo en este cuaderno, con las fuentes" onPress={askNotebook} />
              {decks[deckId] ? <Item icon="spark" title={`Repasar las tarjetas (${decks[deckId]!.cards.length})`} subtitle="Repaso espaciado" onPress={() => setReview(deckId)} /> : null}
              <Item icon="globe" title="Material abierto" subtitle="Traer cursos libres como cuaderno" onPress={() => router.push('/material')} />
            </Group>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
