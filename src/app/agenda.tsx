import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag } from '@/components/list';
import { EmptyState, Pill, SearchBar, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { when } from '@/lib/assistant/actions';
import { noteSnippet, noteTitle, searchNotes } from '@/lib/notes';
import { useChat } from '@/store/chat';

/** Notas y tareas (cifradas en el teléfono). Las notas se abren para editarlas y se buscan (F28-1). */
export default function Agenda() {
  const items = useChat((s) => s.items);
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  const [search, setSearch] = useState('');
  const tasks = items.filter((i) => i.kind === 'task');
  const notes = searchNotes(items, search);
  return (
    <Screen>
      <BackHeader title="Notas y tareas" subtitle="Tus notas, cifradas en el teléfono" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar en mis notas" />
          <Pill label="Nueva" icon="plus" primary onPress={() => router.push('/note')} />
        </View>

        <SectionRow title={`Notas${notes.length ? ` · ${notes.length}` : ''}`} />
        {notes.length === 0 ? (
          search.trim() ? (
            <T size={13} tone="muted">
              Ninguna nota coincide.
            </T>
          ) : (
            <EmptyState icon="chat" title="Aún no hay notas" text="Escribe la primera, comparte un texto desde otra app o pídelo en el chat: «toma nota de…».">
              <Pill label="Nueva nota" icon="plus" primary small onPress={() => router.push('/note')} />
            </EmptyState>
          )
        ) : (
          <Group>
            {notes.map((n, i) => (
              <Item
                key={n.id}
                first={i === 0}
                icon="chat"
                title={noteTitle(n) || 'Sin título'}
                subtitle={`${when(n.updatedAt ?? n.createdAt)}${noteSnippet(n, search) ? ` · ${noteSnippet(n, search)}` : ''}`}
                onPress={() => router.push({ pathname: '/note', params: { id: n.id } })}
                onLongPress={() => remove(n.id)}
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
                onLongPress={() => remove(i.id)}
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
