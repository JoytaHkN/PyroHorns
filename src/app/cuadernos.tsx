import { avisarFaltaModeloBusqueda } from '@/lib/falta-busqueda';
import { router, useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { ImportBar } from '@/components/import-bar';
import { Group, Item, SectionLabel } from '@/components/list';
import type { ImportProgress } from '@/lib/import-progress';
import { NotebookChat } from '@/components/cuaderno/chat';
import { AddText, useGuide } from '@/components/cuaderno/fuentes';
import { LEVELS, TRANSFORMS, type Level } from '@/lib/cuaderno';
import { bookOf, useCuadernos } from '@/store/cuadernos';
import { Markdown } from '@/components/markdown';
import { Directory } from 'expo-file-system';
import { notebookMarkdown } from '@/lib/cuaderno';
import { writeInFolder } from '@/lib/respaldo-auto';
import { NotebookNotes, notesOf } from '@/components/cuaderno/notas';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Studio } from '@/components/studio';
import { ModeloEstudio } from '@/components/estudio/modelo-estudio';
import { T } from '@/components/text';
import { embedModelPath, searchLibrary, type Found } from '@/lib/doc-index';
import { LOOSE, type Doc } from '@/lib/documents';
import { errorSummary } from '@/lib/log';
import { excerpt } from '@/lib/materia';
import { addMaterial } from '@/lib/materia-import';
import { pickDocuments } from '@/lib/pick';
import { haceCuanto } from '@/lib/seguir';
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

const ultima = (list: Doc[]) => (list.length ? Math.max(...list.map((d) => d.createdAt)) : 0);

function Shelf() {
  // Solo las fuentes de un Cuaderno: una biblioteca RAG creada en «Mis documentos» no debe aparecer aquí (son apartados independientes).
  const allDocs = useChat((s) => s.docs);
  const docs = useMemo(() => allDocs.filter((d) => d.scope === 'notebook'), [allDocs]);
  const decks = useMazos((s) => s.decks);
  const books = useCuadernos((s) => s.books);
  // P116: un cuaderno recién creado (sin fuentes aún) también se lista: vive en `books`, no solo en sus documentos.
  const notebooks = useMemo(() => {
    const list = byLibrary(docs);
    const known = new Set(list.map(([l]) => l));
    for (const name of Object.keys(books)) if (name && name !== LOOSE && !known.has(name)) list.push([name, []]);
    return list;
  }, [docs, books]);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const pal = usePalette();
  const reciente = useMemo(() => [...notebooks].sort((a, b) => ultima(b[1]) - ultima(a[1]))[0] ?? null, [notebooks]);
  const resto = notebooks.filter(([l]) => l !== reciente?.[0]);
  const open = (library: string) => router.push({ pathname: '/cuadernos', params: { c: library || LOOSE } });
  const createNotebook = () => {
    const name = newName.trim();
    if (!name) return;
    if (notebooks.some(([library]) => library === name)) return Alert.alert('Ya existe', `Ya tienes un cuaderno llamado «${name}».`);
    // Se anota ya, para que el cuaderno exista aunque se salga sin agregar fuentes.
    useCuadernos.getState().patch(name, () => ({}));
    setCreating(false);
    setNewName('');
    open(name);
  };
  return (
    <Screen keyboard>
      <BackHeader title="Cuadernos" subtitle="Pregunta a tus fuentes y estudia con ellas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {creating ? (
          <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
            <T weight="semibold">Nombre del cuaderno</T>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              onSubmitEditing={createNotebook}
              autoFocus
              placeholder="Ej.: Historia, Finanzas personales…"
              placeholderTextColor={pal.muted}
              accessibilityLabel="Nombre del cuaderno"
              style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small primary label="Crear" onPress={createNotebook} />
              <Pill small label="Cancelar" onPress={() => (setCreating(false), setNewName(''))} />
            </View>
          </Glass>
        ) : null}
        {/* P097: «Seguir en»: el cuaderno con fuentes más recientes; debajo, todos, y los accesos en una tira. */}
        {reciente ? (
          <Pressable onPress={() => open(reciente[0])} accessibilityRole="button" accessibilityLabel={`Seguir en ${reciente[0] || LOOSE}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <Glass raised style={{ borderRadius: 26, padding: 18, gap: 6 }}>
              <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>SEGUIR EN</T>
              <T size={20} weight="bold" numberOfLines={2} maxScale={1.3}>{`${cover(reciente[0] || LOOSE)} ${reciente[0] || LOOSE}`}</T>
              {books[reciente[0]]?.overview?.summary ? <T size={13} tone="muted" numberOfLines={2} maxScale={1.3}>{books[reciente[0]]!.overview!.summary}</T> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <T size={12} tone="muted" style={{ flex: 1 }}>{reciente[1].length ? `${reciente[1].length} ${reciente[1].length === 1 ? 'fuente' : 'fuentes'} · ${haceCuanto(ultima(reciente[1]), Date.now())}` : 'Sin fuentes todavía · agrega la primera'}</T>
                <Pill small primary label="Abrir ➤" onPress={() => open(reciente[0])} />
              </View>
            </Glass>
          </Pressable>
        ) : (
          <Glass raised style={{ borderRadius: 26, padding: 18, gap: 8 }}>
            <T size={18} weight="bold">Tu primer cuaderno</T>
            <T size={13} tone="muted" maxScale={1.3}>Junta apuntes, PDF, audios, páginas web o libros de un tema. Después le preguntas, y te arma resúmenes, cuestionarios, tarjetas, presentaciones y un audio con presentadores.</T>
          </Glass>
        )}
        {resto.length ? <SectionLabel>Mis cuadernos</SectionLabel> : null}
        {resto.map(([library, list]) => {
          const cards = decks[`estudio:${library}`]?.cards.length;
          const made = books[library]?.studio?.length;
          return (
            <Pressable key={library} onPress={() => open(library)} accessibilityRole="button" accessibilityLabel={`${library || LOOSE}, ${list.length} fuentes`} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
              <Glass style={{ borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Tile3D emoji={cover(library || LOOSE)} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T weight="semibold" numberOfLines={2} maxScale={1.3}>{library || LOOSE}</T>
                  <T size={11} tone="muted" maxScale={1.3}>{`${list.length ? `${list.length} ${list.length === 1 ? 'fuente' : 'fuentes'} · ${haceCuanto(ultima(list), Date.now())}` : 'Sin fuentes todavía'}${made ? ` · ${made} materiales` : ''}${cards ? ` · ${cards} tarjetas` : ''}`}</T>
                </View>
                <T size={16} tone="muted">›</T>
              </Glass>
            </Pressable>
          );
        })}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          <Chip label="☁️ Materia desde Drive" soft onPress={() => router.push('/materia-drive')} />
          <Chip label="🌐 Material abierto" soft onPress={() => router.push('/material')} />
          <Chip label="📁 Documentos y copias" soft onPress={() => router.push('/documentos')} />
        </ScrollView>
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 }}>
        <Pill primary icon="plus" label="Nuevo cuaderno" onPress={() => setCreating(true)} />
      </View>
    </Screen>
  );
}

type Tab = 'Fuentes' | 'Chat' | 'Notas' | 'Estudio';

function Notebook({ library }: { library: string }) {
  const pal = usePalette();
  const docs = useChat((s) => s.docs);
  const items = useChat((s) => s.items);
  const name = library || LOOSE;
  const mine = useMemo(() => docs.filter((d) => (d.library ?? '') === library && d.scope === 'notebook'), [docs, library]);
  const notes = notesOf(items, name).length;
  const [tab, setTab] = useState<Tab>(mine.length ? 'Chat' : 'Fuentes');
  // P116: cada pestaña se abre arriba (Estudio llegaba desplazada hacia abajo por donde iba la anterior).
  const scrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [tab]);
  const [load, setLoad] = useState<ImportProgress | null>(null);
  const status = load?.text ?? null;
  const [question, setQuestion] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [guideOpen, setGuideOpen] = useState<string | null>(null);
  const stop = useRef(false);
  const { guides, busy: guiding, make: makeGuide, transform, working } = useGuide(library);
  const book = bookOf(useCuadernos((s) => s.books), library);
  const levelOf = (d: Doc): Level => (!d.active ? 'apagada' : book.levels[d.id] ?? 'completa');
  const setLevel = (d: Doc, level: Level) => {
    useChat.getState().saveDoc({ ...d, active: level !== 'apagada' });
    useCuadernos.getState().patch(library, (b) => ({ levels: { ...b.levels, [d.id]: level } }));
  };

  const ready = () => {
    if (embedModelPath()) return true;
    avisarFaltaModeloBusqueda();
    return false;
  };
  const upload = async () => {
    if (status || !ready()) return;
    try {
      const picked = await pickDocuments({ multiple: true });
      if (!picked.length) return;
      stop.current = false;
      setLoad({ text: 'Revisando los archivos…', fraction: 0, file: 0, files: picked.length });
      const files = picked.map((d) => ({ name: d.name, uri: d.uri, source: `${d.name}|${d.size}|${d.modified}`, stamp: `${d.size}:${d.modified}` }));
      const report = await addMaterial(library, files, () => {}, () => stop.current, setLoad);
      Alert.alert(
        stop.current ? 'Detenido' : 'Fuentes',
        [`${report.added} añadidas${report.same ? `, ${report.same} ya estaban` : ''}.`, ...report.unreadable.slice(0, 5).map((u) => `${u.name}: ${u.why}`), ...report.failed.slice(0, 5)].join('\n'),
      );
    } catch (e) {
      fail(e);
    } finally {
      setLoad(null);
    }
  };
  const search = async () => {
    if (!question.trim() || searching || !ready()) return;
    setSearching(true);
    try {
      setFound(await searchLibrary(library, question.trim(), 4, false, new Set(), 'notebook'));
    } catch (e) {
      fail(e);
    } finally {
      setSearching(false);
    }
  };
  const generalChat = () => {
    useSettings.getState().setRagLibraries([library]);
    useSettings.getState().setUseDocs(true);
    router.navigate('/chat');
  };
  const exportAll = async () => {
    try {
      const notes = notesOf(useChat.getState().items, name).map((n) => ({ title: (n.title ?? '').slice(name.length + 2), text: n.text.replace(/\n\n#(cuaderno|estudio)\s*$/, '') }));
      const results = book.studio.map((r) => ({ label: r.title, text: r.text }));
      const text = notebookMarkdown({ name, overview: book.overview, notes, results, sources: mine.map((d) => d.name) });
      const folder = await Directory.pickDirectoryAsync();
      const file = `${name}.md`.replace(/[\\/:*?"<>|]+/g, ' ');
      await writeInFolder(folder.uri, file, text, 'text/markdown');
      Alert.alert('Exportado', `«${file}» en «${folder.name}»: resumen, fuentes, notas y lo que creaste.`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) fail(e);
    }
  };
  const remove = (d: Doc) =>
    Alert.alert(`¿Quitar ${d.name}?`, 'Se borra de la app; tu archivo no se toca.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => useChat.getState().removeDoc(d.id) },
    ]);

  const searchBlock = (
    <>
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
  );

  return (
    <Screen keyboard>
      <BackHeader title={name} subtitle={`${mine.length} ${mine.length === 1 ? 'fuente' : 'fuentes'}`} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 4, flexWrap: 'wrap' }}>
        {(['Fuentes', 'Chat', 'Notas', 'Estudio'] as Tab[]).map((t) => (
          <Chip key={t} label={`${t === tab ? '● ' : ''}${t}${t === 'Notas' && notes ? ` (${notes})` : ''}`} soft={t !== tab} onPress={() => setTab(t)} />
        ))}
        <Chip label="⬆ Exportar" soft onPress={() => void exportAll()} />
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 6 }}>
        <ModeloEstudio nombre={library} />
      </View>
      {tab === 'Chat' ? (
        <NotebookChat library={library} name={name} extra={searchBlock} />
      ) : (
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
        {/* P116: sigue montada al cambiar de pestaña, para no perder el texto pegado ni el enlace a medio escribir. */}
        <View style={{ display: tab === 'Fuentes' ? 'flex' : 'none', gap: 10 }}>
          <>
            <Group>
              <Item first icon="plus" title="Añadir archivos" subtitle="PDF, Word, PowerPoint, texto, audios, videos, fotos o .zip" onPress={() => void upload()} />
            </Group>
            <AddText library={library} />
            {load ? <ImportBar text={load.text} fraction={load.fraction} file={load.file} files={load.files} onStop={() => (stop.current = true)} /> : null}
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
                      end={<Switch isSelected={d.active} onSelectedChange={(v) => setLevel(d, v ? 'completa' : 'apagada')} />}
                    >
                      {guide && guideOpen === d.id ? (
                        <View style={{ gap: 6, marginTop: 4 }}>
                          <T size={13}>{guide.summary}</T>
                          {guide.topics.length ? <T size={12} tone="muted">{`Temas: ${guide.topics.join(' · ')}`}</T> : null}
                          {guide.questions.map((q) => (
                            <T key={q} size={12} tone="ink">{q}</T>
                          ))}
                          <T size={12} tone="muted">Cuánto usa el chat de esta fuente</T>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {LEVELS.map((l) => (
                              <Chip key={l.id} label={l.label} soft={levelOf(d) !== l.id} onPress={() => setLevel(d, l.id)} />
                            ))}
                          </View>
                          <T size={11} tone="muted">{LEVELS.find((l) => l.id === levelOf(d))!.hint}</T>
                          <T size={12} tone="muted">Sacarle ideas</T>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {TRANSFORMS.map((t) => (
                              <Chip key={t.id} label={working === `${d.id}:${t.id}` ? `${t.label}…` : t.label} soft onPress={() => void transform(d, t.id)} />
                            ))}
                          </View>
                          {(book.insights[d.id] ?? []).map((ins) => (
                            <Glass key={ins.id} style={{ borderRadius: 14, padding: 10, gap: 4 }}>
                              <T size={12} weight="semibold">{ins.label}</T>
                              <Markdown text={ins.text} />
                              <Chip label="Quitar" soft onPress={() => useCuadernos.getState().patch(library, (b) => ({ insights: { ...b.insights, [d.id]: (b.insights[d.id] ?? []).filter((x) => x.id !== ins.id) } }))} />
                            </Glass>
                          ))}
                        </View>
                      ) : null}
                    </Item>
                  );
                })}
              </Group>
            ) : null}
            {mine.length ? <T size={11} tone="muted">El interruptor enciende o apaga la fuente: el chat y el estudio solo usan las encendidas.</T> : null}
          </>
        </View>
        {tab === 'Notas' ? <NotebookNotes library={library} name={name} /> : null}
        {/* Sigue montado al cambiar de pestaña para no cortar lo que está escribiendo. */}
        <View style={{ display: tab === 'Estudio' ? 'flex' : 'none' }}>
          <Studio library={library} onVerFuentes={() => setTab('Fuentes')} />
        </View>
      </ScrollView>
      )}
    </Screen>
  );
}
