import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item, PlasmaTag } from '@/components/list';
import { EmptyState, Pill, SearchBar, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { TiraDeslizable } from '@/components/tira-deslizable';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { cuando as when } from '@/lib/fecha-amigable';
import { NotesGate } from '@/components/notas/bloqueo';
import { ColorPicker } from '@/components/notas/colores';
import { Ordenar } from '@/components/notas/ordenar';
import { Rejilla } from '@/components/notas/rejilla';
import { AUTO_GAP_MS, syncNotas, syncingNotes } from '@/lib/notas-sync-run';
import { useNotasSync } from '@/store/notas-sync';
import { clearReminder, syncReminder } from '@/lib/keep-notice';
import { daysLeft, expired, inSection, keepOf, labelCounts, move, placeBefore, settle, shareText, toggle, withKeep, checklistText, type Section } from '@/lib/keep';
import { useKeepUi } from '@/store/keep-ui';
import { noteSnippet, noteTitle, searchNotes } from '@/lib/notes';
import { BOARD, TEMPLATES, boardTag, connections, dailyNote, tableRows, tagCounts, withTag, type TableSort } from '@/lib/note-tools';
import { uid, useChat } from '@/store/chat';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

/** Notas y tareas (cifradas en el teléfono). Las notas se abren para editarlas y se buscan (F28-1). */
function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={13} weight={on ? 'semibold' : 'regular'}>{label}</T>
    </Pressable>
  );
}

function AgendaInner() {
  const items = useChat((s) => s.items);
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  const undo = useUndo();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'tarjetas' | 'lista' | 'tabla' | 'tablero' | 'mapa'>('tarjetas');
  const [section, setSection] = useState<Section>('notas');
  const [newTask, setNewTask] = useState('');
  const { layout, sort: cardSort, set: setUi } = useKeepUi();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [paint, setPaint] = useState(false);
  const [menu, setMenu] = useState(false);
  const [verTareas, setVerTareas] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [dragging, setDragging] = useState(false);
  const pal = usePalette();
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<TableSort>('recientes');
  const tasks = items.filter((i) => i.kind === 'task');
  const pendientes = tasks.filter((t) => !t.done).length;
  const tags = useMemo(() => tagCounts(items), [items]);
  const found = searchNotes(items, search);
  const notes = (tag ? found.filter((n) => withTag([n], tag).length) : found).filter((n) => !keepOf(n).trashed);
  const visible = useMemo(() => inSection(items, section, search, cardSort), [items, section, search, cardSort]);
  const labels = useMemo(() => labelCounts(items), [items]);
  const chosen = visible.filter((n) => selected.has(n.id));
  // Con la sincronización «sola», al abrir las notas se cruzan con la nube (a lo sumo cada 10 minutos).
  useEffect(() => {
    const cfg = useNotasSync.getState();
    if (cfg.cloud && cfg.auto && Date.now() - cfg.last > AUTO_GAP_MS && !syncingNotes()) {
      void syncNotas().catch((e: unknown) => useNotasSync.getState().set({ report: `${new Date().toLocaleString('es-CL')} · No se pudo: ${e instanceof Error ? e.message : 'error'}` }));
    }
  }, []);
  // La papelera se vacía sola a los 7 días.
  useEffect(() => {
    for (const n of expired(useChat.getState().items, Date.now())) {
      clearReminder(n);
      remove(n.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = (change: Parameters<typeof withKeep>[1]) => {
    for (const n of chosen) {
      const next = withKeep(n, change);
      save(next);
      syncReminder(next);
    }
    setSelected(new Set());
    setPaint(false);
  };
  const toTrash = () => {
    const before = chosen;
    apply({ trashed: Date.now(), pinned: false });
    // Sin aviso ni vuelta atrás, un toque sin querer mandaba la nota a la papelera a ciegas.
    undo(before.length === 1 ? 'Nota enviada a la papelera' : `${before.length} notas enviadas a la papelera`, () => {
      for (const n of before) {
        save(n);
        syncReminder(n);
      }
    });
  };
  const forever = () =>
    Alert.alert('¿Borrar para siempre?', `${chosen.length} ${chosen.length === 1 ? 'nota' : 'notas'}. No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          for (const n of chosen) {
            clearReminder(n);
            remove(n.id);
          }
          setSelected(new Set());
        },
      },
    ]);
  const emptyTrash = () =>
    Alert.alert('¿Vaciar la papelera?', 'Se borran para siempre.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Vaciar', style: 'destructive', onPress: () => visible.forEach((n) => (clearReminder(n), remove(n.id))) },
    ]);
  const tick = (n: (typeof items)[number], itemId: string) => {
    const list = settle(toggle(keepOf(n).list ?? [], itemId));
    // Marcar una casilla no sube la nota al principio: conserva su fecha.
    const next = { ...withKeep(n, { list }, n.updatedAt ?? n.createdAt), text: checklistText(list) };
    save(next);
  };
  const addTask = () => {
    const text = newTask.trim();
    if (!text) return;
    save({ id: uid(), kind: 'task', text, createdAt: Date.now() });
    setNewTask('');
  };
  const newNote = (asList: boolean) => router.push({ pathname: '/note', params: asList ? { lista: '1' } : {} });
  const press = (n: (typeof items)[number]) => {
    if (selected.size) {
      const next = new Set(selected);
      if (next.has(n.id)) next.delete(n.id);
      else next.add(n.id);
      setSelected(next);
    } else router.push({ pathname: '/note', params: { id: n.id } });
  };
  const SECTIONS: { id: Section; label: string }[] = [
    { id: 'notas', label: '💡 Notas' },
    { id: 'recordatorios', label: '⏰ Recordatorios' },
    ...labels.map((l) => ({ id: `etiqueta:${l.label}` as Section, label: `🏷 ${l.label} · ${l.count}` })),
    { id: 'archivo', label: '📦 Archivo' },
    { id: 'papelera', label: '🗑 Papelera' },
  ];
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
  return (
    <Screen>
      <BackHeader title="Notas y tareas" subtitle="Tus notas, cifradas en el teléfono" />
      <ScrollView scrollEnabled={!dragging} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar notas" />
          </View>
          <Pressable onPress={() => setMenu((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: menu }} accessibilityLabel="Más opciones de notas" hitSlop={8} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: pal.line, alignItems: 'center', justifyContent: 'center', backgroundColor: menu ? pal.surface2 : 'transparent' }}>
            <T size={20}>⋯</T>
          </Pressable>
        </View>
        {/* P097: lo que antes eran cinco filas de botones vive aquí; se abre con «⋯». */}
        {menu ? (
          <Glass style={{ borderRadius: 22, padding: 12, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip label="📅 Nota de hoy" on onPress={() => (setMenu(false), today())} />
              <Chip label="🧩 Plantillas" on={picking} onPress={() => setPicking((v) => !v)} />
              <Chip label="⚙ Ajustes de notas" onPress={() => router.push('/notas-ajustes')} />
            </View>
            {picking ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {TEMPLATES.map((t) => (
                  <Chip key={t.id} label={t.name} onPress={() => (setMenu(false), fromTemplate(t))} />
                ))}
              </View>
            ) : null}
            <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.2 }}>VISTA</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(['tarjetas', 'lista', 'tabla', 'tablero', 'mapa'] as const).map((v) => (
                <Chip key={v} label={v === 'tarjetas' ? '🗂 Tarjetas' : v === 'lista' ? 'Lista' : v === 'tabla' ? 'Tabla' : v === 'tablero' ? 'Tablero' : 'Mapa de enlaces'} on={view === v} onPress={() => setView(v)} />
              ))}
            </View>
            {view === 'tarjetas' ? (
              <>
                <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.2 }}>TARJETAS</T>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Chip label={layout === 'cuadricula' ? '▦ Cuadrícula' : '☰ Lista'} onPress={() => setUi({ layout: layout === 'cuadricula' ? 'lista' : 'cuadricula' })} />
                  <Chip label={cardSort === 'manual' ? '↕ Mi orden' : '🕒 Recientes'} onPress={() => setUi({ sort: cardSort === 'manual' ? 'recientes' : 'manual' })} />
                  {(section === 'notas' || section.startsWith('etiqueta:')) && !search.trim() && visible.length > 1 ? <Chip label={ordering ? '✓ Listo' : '☰ Ordenar'} on={ordering} onPress={() => (setOrdering((v) => !v), setUi({ sort: 'manual' }), setMenu(false))} /> : null}
                </View>
              </>
            ) : null}
          </Glass>
        ) : null}
        {view === 'tarjetas' ? (
          <View style={{ gap: 10 }}>
            <TiraDeslizable titulo="Ver">
              {SECTIONS.map((s) => (
                <Chip key={s.id} label={s.label} on={section === s.id} onPress={() => (setSection(s.id), setSelected(new Set()))} />
              ))}
            </TiraDeslizable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => newNote(false)} accessibilityRole="button" style={{ flex: 1, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,160,80,0.45)', paddingVertical: 16, paddingHorizontal: 16 }}>
                <T tone="muted">Tomar una nota…</T>
              </Pressable>
              <Pressable hitSlop={8} onPress={() => newNote(true)} accessibilityRole="button" accessibilityLabel="Nueva lista" style={{ borderRadius: 18, borderWidth: 1, borderColor: 'rgba(128,128,128,0.35)', paddingHorizontal: 16, justifyContent: 'center' }}>
                <T size={18}>☑</T>
              </Pressable>
            </View>
            {section === 'papelera' && visible.length ? (
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Vaciar papelera" onPress={emptyTrash} />
              </View>
            ) : null}
            {selected.size ? (
              <View style={{ gap: 8, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(128,128,128,0.35)', padding: 10 }}>
                <T size={13} weight="semibold">{`${selected.size} ${selected.size === 1 ? 'seleccionada' : 'seleccionadas'}`}</T>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {section === 'papelera' ? (
                    <>
                      <Chip label="↩ Restaurar" onPress={() => apply({ trashed: 0 })} />
                      <Chip label="Borrar para siempre" onPress={forever} />
                    </>
                  ) : (
                    <>
                      <Chip label={chosen.every((n) => keepOf(n).pinned) ? '📌 Soltar' : '📌 Fijar'} onPress={() => apply({ pinned: !chosen.every((n) => keepOf(n).pinned) })} />
                      <Chip label="🎨 Color" onPress={() => setPaint((v) => !v)} />
                      <Chip label={section === 'archivo' ? '📤 Desarchivar' : '📦 Archivar'} onPress={() => apply({ archived: section !== 'archivo' })} />
                      <Chip label="🗑 Papelera" onPress={toTrash} />
                      {cardSort === 'manual' && selected.size === 1 ? (
                        <>
                          <Chip label="↑" onPress={() => move(visible, chosen[0]!.id, -1).forEach(save)} />
                          <Chip label="↓" onPress={() => move(visible, chosen[0]!.id, 1).forEach(save)} />
                        </>
                      ) : null}
                      {selected.size === 1 ? <Chip label="↗ Compartir" onPress={() => void Share.share({ message: shareText(chosen[0]!) })} /> : null}
                    </>
                  )}
                  <Chip label="✕" onPress={() => (setSelected(new Set()), setPaint(false))} />
                </View>
                {paint ? <ColorPicker value={chosen.length && chosen.every((n) => keepOf(n).color === keepOf(chosen[0]!).color) ? keepOf(chosen[0]!).color : undefined} onChange={(id) => apply({ color: id ?? '' })} /> : null}
              </View>
            ) : null}
            {ordering ? (
              <View style={{ gap: 6 }}>
                <T size={12} tone="muted">Arrastra el asa ☰ de cada nota para moverla. Las fijadas quedan arriba.</T>
                <Ordenar key={visible.map((n) => n.id).join()} notes={visible} onDragging={setDragging} onMove={(id, before) => placeBefore(visible, id, before).forEach(save)} />
              </View>
            ) : visible.length ? (
              (() => {
                const pinned = visible.filter((n) => keepOf(n).pinned);
                const groups = pinned.length && pinned.length < visible.length ? [{ title: 'FIJADAS', list: pinned }, { title: 'OTRAS', list: visible.filter((n) => !keepOf(n).pinned) }] : [{ title: '', list: visible }];
                return groups.map((g) => (
                  <View key={g.title || 'todas'} style={{ gap: 6 }}>
                    {g.title ? <T size={11} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginLeft: 4 }}>{g.title}</T> : null}
                    <Rejilla
                      notes={g.list}
                      layout={layout}
                      selected={selected}
                      {...(section === 'papelera' ? { trashNote: (n: (typeof items)[number]) => `Se borra en ${daysLeft(n, Date.now())} d` } : {})}
                      onPress={press}
                      onLongPress={(n) => setSelected(new Set(selected).add(n.id))}
                      onTick={tick}
                    />
                  </View>
                ));
              })()
            ) : (
              <T size={13} tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
                {search.trim() ? 'Ninguna nota coincide.' : section === 'papelera' ? 'La papelera está vacía. Lo que borres se queda aquí 7 días.' : section === 'archivo' ? 'No hay notas archivadas.' : section === 'recordatorios' ? 'No hay notas con recordatorio.' : 'Aquí aparecerán tus notas. Toca «Tomar una nota…».'}
              </T>
            )}
          </View>
        ) : null}
        {view !== 'tarjetas' && tags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="Todas" on={!tag} onPress={() => setTag(null)} />
            {tags.slice(0, 20).map((t) => (
              <Chip key={t.tag} label={`#${t.tag} · ${t.count}`} on={tag === t.tag} onPress={() => setTag(tag === t.tag ? null : t.tag)} />
            ))}
          </View>
        ) : null}

        {view !== 'tarjetas' ? <SectionRow title={`${view === 'mapa' ? 'Mapa' : 'Notas'}${notes.length ? ` · ${view === 'mapa' ? map.length : notes.length}` : ''}`} /> : null}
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
              <Pressable hitSlop={8} key={r.id} onPress={() => router.push({ pathname: '/note', params: { id: r.id } })} accessibilityRole="button" style={{ flexDirection: 'row', paddingVertical: 8, borderTopWidth: 1, borderColor: 'rgba(128,128,128,0.25)' }}>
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

        {/* P097: las tareas, plegadas, con cuántas quedan. */}
        <Pressable onPress={() => setVerTareas((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: verTareas }} accessibilityLabel={`Tareas, ${pendientes} pendientes`}>
          <Glass style={{ borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T weight="semibold" size={14}>☑ Tareas</T>
            <T size={12} tone="muted" style={{ flex: 1 }}>{tasks.length ? `${pendientes} ${pendientes === 1 ? 'pendiente' : 'pendientes'}` : 'Sin tareas'}</T>
            <T size={13} tone="muted">{verTareas ? '▴' : '▾'}</T>
          </Glass>
        </Pressable>
        {verTareas ? (
          <>
        {/* Una tarea se anota aquí mismo, sin modelo ni chat. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            value={newTask}
            onChangeText={setNewTask}
            onSubmitEditing={addTask}
            returnKeyType="done"
            placeholder="Nueva tarea…"
            placeholderTextColor={pal.muted}
            accessibilityLabel="Nueva tarea"
            style={{ flex: 1, minHeight: 48, borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, color: pal.ink, fontSize: 15 }}
          />
          <Pill small label="Añadir" icon="plus" primary onPress={addTask} />
        </View>
        {tasks.length === 0 ? (
          <T size={13} tone="muted">
            Sin tareas. Escríbela arriba o pídela en el chat: «anota la tarea…».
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
          </>
        ) : null}
        <T size={12} tone="muted" style={{ textAlign: 'center' }}>
          Toca una nota para editarla o una tarea para marcarla; mantén pulsado para borrar.
        </T>
      </ScrollView>
      <Pressable
        onPress={() => router.push('/note')}
        accessibilityRole="button"
        accessibilityLabel="Nueva nota"
        style={{ position: 'absolute', right: 20, bottom: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: pal.ink, alignItems: 'center', justifyContent: 'center', elevation: 6 }}
      >
        <T size={30} style={{ color: pal.bg }}>＋</T>
      </Pressable>
    </Screen>
  );
}

export default function Agenda() {
  return (
    <NotesGate>
      <AgendaInner />
    </NotesGate>
  );
}
