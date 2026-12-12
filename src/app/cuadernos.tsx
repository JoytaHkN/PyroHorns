import { router, useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { NotebookChat } from '@/components/cuaderno/chat';
import { AddText, useGuide } from '@/components/cuaderno/fuentes';
import { NotebookNotes, notesOf } from '@/components/cuaderno/notas';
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

type Tab = 'Fuentes' | 'Chat' | 'Notas' | 'Estudio';

function Notebook({ library }: { library: string }) {
  const pal = usePalette();
  const docs = useChat((s) => s.docs);
  const items = useChat((s) => s.items);
  const name = library || LOOSE;
  const mine = useMemo(() => docs.filter((d) => (d.library ?? '') === library), [docs, library]);
  const notes = notesOf(items, name).length;
  const [tab, setTab] = useState<Tab>(mine.length ? 'Chat' : 'Fuentes');
  const [status, setStatus] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [guideOpen, setGuideOpen] = useState<string | null>(null);
  const stop = useRef(false);
  const { guides, busy: guiding, make: makeGuide } = useGuide(library);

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
  const generalChat = () => {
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
      <BackHeader title={name} subtitle={`${mine.length} ${mine.length === 1 ? 'fuente' : 'fuentes'}`} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 4, flexWrap: 'wrap' }}>
        {(['Fuentes', 'Chat', 'Notas', 'Estudio'] as Tab[]).map((t) => (
          <Chip key={t} label={`${t === tab ? '● ' : ''}${t}${t === 'Notas' && notes ? ` (${notes})` : ''}`} soft={t !== tab} onPress={() => setTab(t)} />
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {tab === 'Fuentes' ? (
          <>
            <Group>
              <Item first icon="plus" title="Añadir archivos" subtitle="PDF, Word, PowerPoint, texto, audios, videos, fotos, .pkt o .zip" onPress={() => void upload()} />
            </Group>
            <AddText library={library} />
            {status ? (
              <Glass style={{ borderRadius: 18, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <ActivityIndicator />
                <T size={13} style={{ flex: 1 }}>{status}</T>
                <Pill small label="Detener" onPress={() => (stop.current = true)} />
              </Glass>
            ) : null}
            {mine.length ? (
              <Group>
                {mine.map((d, i) => {
                  const guide = guides[d.id];
                  return (
                    <Item
                      key={d.id}
                      first={i === 0}
                      icon="note"
                      title={d.name}
                      subtitle={guiding === d.id ? 'Leyendo la fuente…' : `${d.chunks} fragmentos · toca para ver su guía · mantén pulsado para quitar`}
                      onPress={() => (guide ? setGuideOpen(guideOpen === d.id ? null : d.id) : void makeGuide(d).then(() => setGuideOpen(d.id)))}
                      onLongPress={() => remove(d)}
                      end={<Switch isSelected={d.active} onSelectedChange={(v) => useChat.getState().saveDoc({ ...d, active: v })} />}
                    >
                      {guide && guideOpen === d.id ? (
                        <View style={{ gap: 4, marginTop: 4 }}>
                          <T size={13}>{guide.summary}</T>
                          {guide.topics.length ? <T size={12} tone="muted">{`Temas: ${guide.topics.join(' · ')}`}</T> : null}
                          {guide.questions.map((q) => (
                            <T key={q} size={12} tone="ink">{q}</T>
                          ))}
                        </View>
                      ) : null}
                    </Item>
                  );
                })}
              </Group>
            ) : null}
            <T size={11} tone="muted">El interruptor enciende o apaga la fuente: el chat y el estudio solo usan las encendidas.</T>
          </>
        ) : null}
        {tab === 'Chat' ? (
          <>
            <NotebookChat library={library} name={name} />
            <SectionLabel>Buscar en las fuentes (sin modelo)</SectionLabel>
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
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pill small label={searching ? 'Buscando…' : 'Buscar'} icon="search" onPress={() => void search()} />
                <Pill small label="Abrir en el chat general" onPress={generalChat} />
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
        {tab === 'Notas' ? <NotebookNotes library={library} name={name} /> : null}
        {/* Sigue montado al cambiar de pestaña para no cortar lo que está escribiendo. */}
        <View style={{ display: tab === 'Estudio' ? 'flex' : 'none' }}>
          <Studio library={library} />
        </View>
      </ScrollView>
    </Screen>
  );
}
