import { router, useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Studio } from '@/components/studio';
import { T } from '@/components/text';
import { embedModelPath, searchLibrary, type Found } from '@/lib/doc-index';
import { LOOSE, type Doc } from '@/lib/documents';
import { errorSummary } from '@/lib/log';
import { excerpt } from '@/lib/materia';
import { addMaterial } from '@/lib/materia-import';
import { pickDocuments } from '@/lib/pick';
import { useChat } from '@/store/chat';
import { useMazos } from '@/store/mazos';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const COVERS = ['📓', '📘', '📗', '📙', '📕', '📔'];
const cover = (name: string) => COVERS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COVERS.length]!;
const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

/** Cuadernos (la idea de NotebookLM, dentro del teléfono): fuentes tuyas, preguntas con citas y material para estudiar. */
export default function Cuadernos() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  return c ? <Notebook library={c === LOOSE ? '' : c} /> : <Shelf />;
}

function byLibrary(docs: Doc[]): [string, Doc[]][] {
  const map = new Map<string, Doc[]>();
  for (const d of docs) map.set(d.library ?? '', [...(map.get(d.library ?? '') ?? []), d]);
  return [...map];
}

function Shelf() {
  const docs = useChat((s) => s.docs);
  const decks = useMazos((s) => s.decks);
  const notebooks = useMemo(() => byLibrary(docs), [docs]);
  return (
    <Screen>
      <BackHeader title="Cuadernos" subtitle="Pregunta a tus fuentes y estudia con ellas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {notebooks.length ? (
          <Group>
            {notebooks.map(([library, list], i) => {
              const cards = decks[`estudio:${library}`]?.cards.length;
              return (
                <Item
                  key={library}
                  first={i === 0}
                  icon="note"
                  tile={<Tile3D emoji={cover(library || LOOSE)} size={40} />}
                  title={library || LOOSE}
                  subtitle={`${list.length} ${list.length === 1 ? 'fuente' : 'fuentes'}${cards ? ` · ${cards} tarjetas` : ''}`}
                  onPress={() => router.push({ pathname: '/cuadernos', params: { c: library || LOOSE } })}
                />
              );
            })}
          </Group>
        ) : (
          <Glass raised style={{ borderRadius: 22, padding: 16, gap: 8 }}>
            <T weight="semibold">Tu primer cuaderno</T>
            <T size={13} tone="muted">Junta apuntes, PDF, audios o libros de un tema. Después le preguntas y te arma resúmenes, cuestionarios, tarjetas y un resumen en audio.</T>
          </Glass>
        )}
        <Group>
          <Item first icon="plus" title="Nuevo cuaderno" subtitle="Con tus archivos" onPress={() => router.push('/biblioteca-nueva')} />
          <Item icon="globe" title="Material abierto" subtitle="Cursos libres listos para traer" onPress={() => router.push('/material')} />
          <Item icon="folder" title="Documentos y copias" subtitle="Exportar, importar y buscar en ellos desde el chat" onPress={() => router.push('/documentos')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}

type Tab = 'Fuentes' | 'Preguntar' | 'Estudio';

function Notebook({ library }: { library: string }) {
  const pal = usePalette();
  const docs = useChat((s) => s.docs);
  const mine = useMemo(() => docs.filter((d) => (d.library ?? '') === library), [docs, library]);
  const [tab, setTab] = useState<Tab>(mine.length ? 'Estudio' : 'Fuentes');
  const [status, setStatus] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);
  const stop = useRef(false);

  const ready = () => {
    if (embedModelPath()) return true;
    Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear el primer cuaderno.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Ir', onPress: () => router.push('/biblioteca-nueva') },
    ]);
    return false;
  };
  const upload = async () => {
    if (status || !ready()) return;
    try {
      const picked = await pickDocuments({ multiple: true });
      if (!picked.length) return;
      stop.current = false;
      setStatus('Revisando los archivos…');
      const files = picked.map((d) => ({ name: d.name, uri: d.uri, source: `${d.name}|${d.size}|${d.modified}`, stamp: `${d.size}:${d.modified}` }));
      const report = await addMaterial(library, files, setStatus, () => stop.current);
      Alert.alert(
        stop.current ? 'Detenido' : 'Fuentes',
        [`${report.added} añadidas${report.same ? `, ${report.same} ya estaban` : ''}.`, ...report.unreadable.slice(0, 5).map((u) => `${u.name}: ${u.why}`), ...report.failed.slice(0, 5)].join('\n'),
      );
    } catch (e) {
      fail(e);
    } finally {
      setStatus(null);
    }
  };
  const search = async () => {
    if (!question.trim() || searching || !ready()) return;
    setSearching(true);
    try {
      setFound(await searchLibrary(library, question.trim(), 4));
    } catch (e) {
      fail(e);
    } finally {
      setSearching(false);
    }
  };
  const chat = () => {
    useSettings.getState().setRagLibraries([library]);
    useSettings.getState().setUseDocs(true);
    router.push('/chat');
  };
  const remove = (d: Doc) =>
    Alert.alert(`¿Quitar ${d.name}?`, 'Se borra de la app; tu archivo no se toca.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => useChat.getState().removeDoc(d.id) },
    ]);

  return (
    <Screen>
      <BackHeader title={library || LOOSE} subtitle={`${mine.length} ${mine.length === 1 ? 'fuente' : 'fuentes'}`} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 4 }}>
        {(['Fuentes', 'Preguntar', 'Estudio'] as Tab[]).map((t) => (
          <Chip key={t} label={`${t === tab ? '● ' : ''}${t}`} soft={t !== tab} onPress={() => setTab(t)} />
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {tab === 'Fuentes' ? (
          <>
            <Group>
              <Item first icon="plus" title="Añadir fuentes" subtitle="PDF, Word, PowerPoint, texto, audios, videos, fotos, .pkt o .zip" onPress={() => void upload()} />
            </Group>
            {status ? (
              <Glass style={{ borderRadius: 18, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <ActivityIndicator />
                <T size={13} style={{ flex: 1 }}>{status}</T>
                <Pill small label="Detener" onPress={() => (stop.current = true)} />
              </Glass>
            ) : null}
            {mine.length ? (
              <Group>
                {mine.map((d, i) => (
                  <Item
                    key={d.id}
                    first={i === 0}
                    icon="note"
                    title={d.name}
                    subtitle={`${d.chunks} fragmentos · mantén pulsado para quitar`}
                    onLongPress={() => remove(d)}
                    end={<Switch isSelected={d.active} onSelectedChange={(v) => useChat.getState().saveDoc({ ...d, active: v })} />}
                  />
                ))}
              </Group>
            ) : null}
          </>
        ) : null}
        {tab === 'Preguntar' ? (
          <>
            <Group>
              <Item first icon="chat" title="Conversar con el cuaderno" subtitle="El chat responde buscando solo aquí y muestra de dónde sacó cada cosa" onPress={chat} />
            </Group>
            <SectionLabel>Buscar en las fuentes</SectionLabel>
            <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
              <TextInput
                value={question}
                onChangeText={setQuestion}
                onSubmitEditing={() => void search()}
                placeholder="¿Qué quieres encontrar?"
                accessibilityLabel="Buscar en las fuentes"
                placeholderTextColor={pal.muted}
                style={{ color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 6 }}
              />
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label={searching ? 'Buscando…' : 'Buscar'} icon="search" onPress={() => void search()} />
              </View>
            </Glass>
            {found?.map((f, i) => (
              <Pressable key={i} onPress={() => Alert.alert(f.doc, f.text)} accessibilityRole="button">
                <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
                  <T size={13}>{`«${excerpt(f.text)}»`}</T>
                  <T size={11} tone="muted">{f.doc}</T>
                </Glass>
              </Pressable>
            ))}
            {found && !found.length ? <T size={13} tone="muted">Este cuaderno no tiene fragmentos para buscar.</T> : null}
          </>
        ) : null}
        {/* Sigue montado al cambiar de pestaña para no cortar lo que está escribiendo. */}
        <View style={{ display: tab === 'Estudio' ? 'flex' : 'none' }}>
          <Studio library={library} />
        </View>
      </ScrollView>
    </Screen>
  );
}
