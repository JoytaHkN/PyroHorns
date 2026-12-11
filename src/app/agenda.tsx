import { router } from 'expo-router';
import { Directory, File } from 'expo-file-system';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag } from '@/components/list';
import { EmptyState, Pill, SearchBar, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { when } from '@/lib/assistant/actions';
import { noteSnippet, noteTitle, searchNotes } from '@/lib/notes';
import { BOARD, TEMPLATES, boardTag, connections, dailyNote, fileName, fromMarkdown, tableRows, tagCounts, toMarkdown, withTag, type TableSort } from '@/lib/note-tools';
import { pickDocuments } from '@/lib/pick';
import { uid, useChat } from '@/store/chat';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

/** Notas y tareas (cifradas en el teléfono). Las notas se abren para editarlas y se buscan (F28-1). */
function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

export default function Agenda() {
  const items = useChat((s) => s.items);
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  const undo = useUndo();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'lista' | 'tabla' | 'tablero' | 'mapa'>('lista');
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<TableSort>('recientes');
  const tasks = items.filter((i) => i.kind === 'task');
  const tags = useMemo(() => tagCounts(items), [items]);
  const found = searchNotes(items, search);
  const notes = tag ? found.filter((n) => withTag([n], tag).length) : found;
  const rows = useMemo(() => tableRows(notes, sort), [notes, sort]);
  const map = useMemo(() => connections(items), [items]);

  const today = () => {
    const note = dailyNote(items, new Date(), uid());
    if (!items.some((i) => i.id === note.id)) save(note);
    router.push({ pathname: '/note', params: { id: note.id } });
  };
  // Android solo muestra 3 botones en un aviso: las plantillas se eligen en la propia pantalla.
  const [picking, setPicking] = useState(false);
  const fromTemplate = (t: (typeof TEMPLATES)[number]) => {
    const id = uid();
    setPicking(false);
    save({ id, kind: 'note', title: t.name, text: t.text, createdAt: Date.now(), updatedAt: Date.now() });
    router.push({ pathname: '/note', params: { id } });
  };
  const importMd = async () => {
    try {
      let n = 0;
      for (const f of await pickDocuments({ multiple: true })) {
        if (!/\.(md|markdown|txt)$/i.test(f.name) || f.size > 2_000_000) continue;
        save(fromMarkdown(f.name, await new File(f.uri).text(), uid(), Date.now()));
        n++;
      }
      Alert.alert('Importar', n ? `${n} notas importadas.` : 'No elegiste archivos .md.');
    } catch (e) {
      Alert.alert('No se pudo importar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };
  const exportMd = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      const used = new Set<string>();
      let n = 0;
      for (const note of items.filter((i) => i.kind === 'note')) {
        let name = fileName(note);
        while (used.has(name.toLowerCase())) name = name.replace(/\.md$/, ` (${++n}).md`);
        used.add(name.toLowerCase());
        await folder.createFile(name, 'text/markdown').write(toMarkdown(note));
      }
      Alert.alert('Exportadas', `${used.size} notas en «${folder.name}». Ábrelas con Obsidian como una bóveda.`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) Alert.alert('No se pudo exportar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };
  return (
    <Screen>
      <BackHeader title="Notas y tareas" subtitle="Tus notas, cifradas en el teléfono" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar en mis notas" />
          <Pill label="Nueva" icon="plus" primary onPress={() => router.push('/note')} />
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label="📅 Nota de hoy" on onPress={today} />
          <Chip label="🧩 Plantillas" on={picking} onPress={() => setPicking((v) => !v)} />
          <Chip label="⬇ Importar .md" onPress={() => void importMd()} />
          <Chip label="⬆ Exportar .md" onPress={() => void exportMd()} />
        </View>
        {picking ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {TEMPLATES.map((t) => (
              <Chip key={t.id} label={t.name} onPress={() => fromTemplate(t)} />
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {(['lista', 'tabla', 'tablero', 'mapa'] as const).map((v) => (
            <Chip key={v} label={v === 'lista' ? 'Lista' : v === 'tabla' ? 'Tabla' : v === 'tablero' ? 'Tablero' : 'Mapa de enlaces'} on={view === v} onPress={() => setView(v)} />
          ))}
        </View>
        {tags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="Todas" on={!tag} onPress={() => setTag(null)} />
            {tags.slice(0, 20).map((t) => (
              <Chip key={t.tag} label={`#${t.tag} · ${t.count}`} on={tag === t.tag} onPress={() => setTag(tag === t.tag ? null : t.tag)} />
            ))}
          </View>
        ) : null}

        <SectionRow title={`${view === 'mapa' ? 'Mapa' : 'Notas'}${notes.length ? ` · ${view === 'mapa' ? map.length : notes.length}` : ''}`} />
        {view === 'tabla' && notes.length ? (
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Chip label="Más recientes" on={sort === 'recientes'} onPress={() => setSort('recientes')} />
              <Chip label="Por título" on={sort === 'titulo'} onPress={() => setSort('titulo')} />
            </View>
            <View style={{ flexDirection: 'row', paddingVertical: 4 }}>
              <T size={11} tone="muted" style={{ flex: 3 }}>Título</T>
              <T size={11} tone="muted" style={{ flex: 2 }}>Etiquetas</T>
              <T size={11} tone="muted" style={{ flex: 1 }}>Enlaces</T>
            </View>
            {rows.map((r) => (
              <Pressable key={r.id} onPress={() => router.push({ pathname: '/note', params: { id: r.id } })} accessibilityRole="button" style={{ flexDirection: 'row', paddingVertical: 8, borderTopWidth: 1, borderColor: 'rgba(128,128,128,0.25)' }}>
                <T size={13} numberOfLines={1} style={{ flex: 3 }}>{r.title}</T>
                <T size={12} tone="muted" numberOfLines={1} style={{ flex: 2 }}>{r.tags.map((t) => `#${t}`).join(' ')}</T>
                <T size={12} tone="muted" style={{ flex: 1 }}>{String(r.links)}</T>
              </Pressable>
            ))}
          </View>
        ) : null}
        {view === 'tablero' ? (
          <View style={{ gap: 8 }}>
            {BOARD.map((column) => {
              const cards = notes.filter((n) => boardTag(n.text) === column.tag);
              return (
                <View key={column.tag} style={{ gap: 4 }}>
                  <T weight="semibold">{`${column.label} · ${cards.length}`}</T>
                  {cards.length ? (
                    <Group>
                      {cards.map((n, i) => (
                        <Item key={n.id} first={i === 0} icon="note" title={noteTitle(n) || 'Sin título'} onPress={() => router.push({ pathname: '/note', params: { id: n.id } })} />
                      ))}
                    </Group>
                  ) : null}
                </View>
              );
            })}
            <T size={12} tone="muted">Pon una nota en el tablero desde la propia nota, o escribiendo #pendiente, #haciendo o #hecho.</T>
          </View>
        ) : null}
        {view === 'mapa' ? (
          map.length ? (
            <Group>
              {map.map((c, i) => (
                <Item
                  key={c.note.id}
                  first={i === 0}
                  icon="branch"
                  title={noteTitle(c.note) || 'Sin título'}
                  subtitle={c.neighbors.length ? `${c.neighbors.length} ${c.neighbors.length === 1 ? 'conexión' : 'conexiones'}${': ' + c.neighbors.map(noteTitle).join(', ')}` : 'Sin enlaces: usa [[título]] para unirla a otra'}
                  onPress={() => router.push({ pathname: '/note', params: { id: c.note.id } })}
                />
              ))}
            </Group>
          ) : (
            <T size={13} tone="muted">Aún no hay notas.</T>
          )
        ) : null}
        {view !== 'lista' ? null : notes.length === 0 ? (
          search.trim() || tag ? (
            <T size={13} tone="muted">
              Ninguna nota coincide.
            </T>
          ) : (
            <EmptyState icon="note" title="Aún no hay notas" text="Escribe la primera, comparte un texto desde otra app o pídelo en el chat: «toma nota de…».">
              <Pill label="Nueva nota" icon="plus" primary small onPress={() => router.push('/note')} />
            </EmptyState>
          )
        ) : (
          <Group>
            {notes.map((n, i) => (
              <Item
                key={n.id}
                first={i === 0}
                icon="note"
                title={noteTitle(n) || 'Sin título'}
                subtitle={`${when(n.updatedAt ?? n.createdAt)}${noteSnippet(n, search) ? ` · ${noteSnippet(n, search)}` : ''}`}
                onPress={() => router.push({ pathname: '/note', params: { id: n.id } })}
                onLongPress={() => undo('Nota borrada', remove(n.id))}
              />
            ))}
          </Group>
        )}

        <SectionRow title={`Tareas${tasks.length ? ` · ${tasks.length}` : ''}`} />
        {tasks.length === 0 ? (
          <T size={13} tone="muted">
            Sin tareas. Pídelo en el chat: «anota la tarea…».
          </T>
        ) : (
          <Group>
            {tasks.map((i, n) => (
              <Item
                key={i.id}
                first={n === 0}
                icon={i.done ? 'check' : 'tasks'}
                title={i.text}
                subtitle={i.due ? when(i.due) : when(i.createdAt)}
                onPress={() => save({ ...i, done: !i.done })}
                onLongPress={() => undo('Tarea borrada', remove(i.id))}
                end={i.done ? <PlasmaTag>Hecha</PlasmaTag> : undefined}
              />
            ))}
          </Group>
        )}
        <T size={12} tone="muted" style={{ textAlign: 'center' }}>
          Toca una nota para editarla o una tarea para marcarla; mantén pulsado para borrar.
        </T>
      </ScrollView>
    </Screen>
  );
}
