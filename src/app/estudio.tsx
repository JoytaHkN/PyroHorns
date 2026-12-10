import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { DeckReview } from '@/components/deck-review';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { shortAnswer } from '@/lib/engine';
import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext, type ArtifactKind } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { speakText } from '@/lib/voice/speak';
import { chunksOfDoc, uid, useChat } from '@/store/chat';
import { useMazos } from '@/store/mazos';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 8 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

/** Estudio: cada biblioteca es un cuaderno del que el modelo local saca material para estudiar. */
export default function Estudio() {
  const docs = useChat((s) => s.docs);
  const decks = useMazos((s) => s.decks);
  const libraries = useMemo(() => [...new Set(docs.map((d) => d.library ?? ''))], [docs]);
  const [library, setLibrary] = useState<string | null>(null);
  const [busy, setBusy] = useState<ArtifactKind | null>(null);
  const [result, setResult] = useState<{ kind: ArtifactKind; text: string } | null>(null);
  const [review, setReview] = useState<string | null>(null);
  // Desde una asignatura se llega con su cuaderno ya elegido.
  const asked = useLocalSearchParams<{ library?: string }>().library;
  const current = library ?? (asked !== undefined && libraries.includes(asked) ? asked : (libraries[0] ?? null));
  const name = current === '' ? 'Sueltos' : current;
  const deckId = `estudio:${current}`;

  const make = async (kind: ArtifactKind) => {
    if (busy || current === null) return;
    setBusy(kind);
    setResult(null);
    try {
      const texts: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === current && x.active)) texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
      if (!texts.length) throw new Error('Esta biblioteca no tiene documentos encendidos.');
      const raw = await shortAnswer(artifactPrompt(kind, pickContext(texts), name!), kind.maxTokens);
      if (raw === null) throw new Error('Esto necesita un modelo local: elige uno en el selector del chat.');
      const text = cleanArtifact(raw);
      if (!text) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
      setResult({ kind, text });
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
  const addCards = () => {
    if (!result) return;
    const cards = parseCards(result.text);
    if (!cards.length) return Alert.alert('Sin tarjetas', 'El modelo no usó el formato P: / R:. Prueba otra vez o crea las «Tarjetas de repaso».');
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
      <BackHeader title="Estudio" subtitle="Convierte tus documentos en material de estudio" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {review && decks[review] ? (
          <DeckReview deck={decks[review]!} onClose={() => setReview(null)} />
        ) : !libraries.length ? (
          <Group>
            <Item first icon="plus" title="Primero crea un cuaderno" subtitle="Un cuaderno es una biblioteca con tus apuntes, PDF o libros" onPress={() => router.push('/biblioteca-nueva')} />
            <Item icon="globe" title="Material abierto" subtitle="Cursos libres que puedes traer como cuaderno" onPress={() => router.push('/material')} />
          </Group>
        ) : (
          <>
            <SectionLabel>Cuaderno</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {libraries.map((l) => (
                <Chip key={l || 'sueltos'} label={l || 'Sueltos'} on={l === current} onPress={() => setLibrary(l)} />
              ))}
            </View>
            <SectionLabel>Crear con el modelo local</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {ARTIFACTS.map((a) => (
                <Chip key={a.id} label={`${a.emoji} ${a.label}`} onPress={() => void make(a)} />
              ))}
            </View>
            <T size={11} tone="muted">Usa unos 4.500 caracteres repartidos por todo el cuaderno. Con un modelo de 1,7B puede equivocarse: revísalo antes de estudiarlo.</T>
            {busy ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ActivityIndicator />
                <T size={13}>{`Creando «${busy.label}»…`}</T>
              </View>
            ) : null}
            {result ? (
              <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
                <T weight="semibold">{`${result.kind.emoji} ${result.kind.label} · ${name}`}</T>
                <Markdown text={result.text} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label="Guardar como nota" onPress={saveNote} />
                  {['preguntas', 'cuestionario', 'tarjetas'].includes(result.kind.id) ? <Chip label="Añadir al repaso" on onPress={addCards} /> : null}
                  <Chip label="🔊 Escuchar" onPress={() => speakText(result.text)} />
                </View>
              </Glass>
            ) : null}
            <SectionLabel>Más</SectionLabel>
            <Group>
              <Item first icon="globe" title="Material abierto" subtitle="Cursos libres que puedes traer como cuaderno" onPress={() => router.push('/material')} />
              <Item icon="chat" title="Preguntarle al cuaderno" subtitle="Abre el chat buscando solo en este cuaderno, con las fuentes" onPress={askNotebook} />
              {decks[deckId] ? <Item icon="spark" title={`Repasar las tarjetas (${decks[deckId]!.cards.length})`} subtitle="Repaso espaciado" onPress={() => setReview(deckId)} /> : null}
            </Group>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
