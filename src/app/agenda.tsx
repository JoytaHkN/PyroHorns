import { router } from 'expo-router';
import { Button, Input } from 'heroui-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { when } from '@/lib/assistant/actions';
import { noteSnippet, noteTitle, searchNotes } from '@/lib/notes';
import { useChat } from '@/store/chat';
import type { AgendaItem } from '@/types/chat';

/** Notas y tareas (se guardan cifradas en el teléfono). Las notas se abren para editarlas y se buscan (F28-1). */
export default function Agenda() {
  const items = useChat((s) => s.items);
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  const [search, setSearch] = useState('');
  const tasks = items.filter((i) => i.kind === 'task');
  const notes = searchNotes(items, search);
  const open = (note: AgendaItem) => router.push({ pathname: '/note', params: { id: note.id } });
  return (
    <Screen>
      <BackHeader title="Notas y tareas" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Input value={search} onChangeText={setSearch} placeholder="Buscar en mis notas" accessibilityLabel="Buscar en mis notas" />
          </View>
          <Button onPress={() => router.push('/note')}>
            <Button.Label>Nueva nota</Button.Label>
          </Button>
        </View>

        <SectionLabel>Notas</SectionLabel>
        {notes.length === 0 ? (
          <T size={13} tone="muted">
            {search.trim() ? 'Ninguna nota coincide.' : 'Sin notas. Toca «Nueva nota» o pídelo en el chat: «toma nota de…».'}
          </T>
        ) : (
          <Group>
            {notes.map((n, i) => (
              <Item
                key={n.id}
                first={i === 0}
                icon="chat"
                title={noteTitle(n) || 'Sin título'}
                subtitle={`${when(n.updatedAt ?? n.createdAt)}${noteSnippet(n, search) ? ` · ${noteSnippet(n, search)}` : ''}`}
                onPress={() => open(n)}
                onLongPress={() => remove(n.id)}
              />
            ))}
          </Group>
        )}

        <SectionLabel>Tareas</SectionLabel>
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
        <T size={12} tone="muted">
          Toca una nota para editarla o una tarea para marcarla; mantén pulsado para borrar.
        </T>
      </ScrollView>
    </Screen>
  );
}
