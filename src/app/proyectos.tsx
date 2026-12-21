import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { cardsIn, COLUMNS, progress, summary } from '@/lib/proyectos';
import { uid } from '@/store/chat';
import { useProyectos } from '@/store/proyectos';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const today = () => new Date().toISOString().slice(0, 10);

/** Tableros de tareas (Pendiente → Haciendo → Hecho), locales y sin cuenta. */
export default function Proyectos() {
  const pal = usePalette();
  const { boards, createBoard, removeBoard, add, move, remove } = useProyectos();
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const board = boards.find((b) => b.id === openId) ?? null;
  const input = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  if (!board) {
    return (
      <Screen keyboard>
        <BackHeader title="Proyectos" subtitle="Tableros de tareas, sin servidor ni cuenta" />
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {boards.length ? (
            <Group>
              {boards.map((b, i) => (
                <Item key={b.id} first={i === 0} icon="note" title={b.name} subtitle={summary(b, today())} onPress={() => setOpenId(b.id)} />
              ))}
            </Group>
          ) : (
            <T size={13} tone="muted">Aún no tienes tableros. Crea el primero abajo.</T>
          )}
          <SectionLabel>Nuevo tablero</SectionLabel>
          <TextInput value={name} onChangeText={setName} placeholder="Nombre, por ejemplo: Tesis" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Nombre del tablero" />
          <Pill
            primary
            label="Crear tablero"
            onPress={() => {
              if (!name.trim()) return;
              const id = uid();
              createBoard(id, name.trim());
              setName('');
              setOpenId(id);
            }}
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen keyboard>
      <BackHeader title={board.name} subtitle={summary(board, today())} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ProgressBar value={progress(board)} />
        <TextInput value={title} onChangeText={setTitle} placeholder="Nueva tarea" placeholderTextColor={pal.muted} style={input} accessibilityLabel="Nueva tarea" onSubmitEditing={() => undefined} />
        <Pill
          small
          label="Añadir"
          onPress={() => {
            if (!title.trim()) return;
            add(board.id, { id: uid(), title: title.trim(), createdAt: Date.now() });
            setTitle('');
          }}
        />
        {COLUMNS.map((col) => {
          const cards = cardsIn(board, col.key);
          return (
            <View key={col.key} style={{ gap: 6 }}>
              <SectionLabel>{`${col.label} (${cards.length})`}</SectionLabel>
              {cards.length ? (
                <Group>
                  {cards.map((c, i) => (
                    <Item
                      key={c.id}
                      first={i === 0}
                      icon="note"
                      title={c.title}
                      subtitle={c.due ? `Para el ${c.due}` : undefined}
                      onPress={() =>
                        Alert.alert(c.title, 'Mover o borrar la tarea.', [
                          ...(col.key !== 'hecho' ? [{ text: 'Avanzar →', onPress: () => move(board.id, c.id, 1) }] : []),
                          ...(col.key !== 'pendiente' ? [{ text: '← Retroceder', onPress: () => move(board.id, c.id, -1) }] : []),
                          { text: 'Borrar', style: 'destructive' as const, onPress: () => remove(board.id, c.id) },
                          { text: 'Cerrar', style: 'cancel' as const },
                        ])
                      }
                    />
                  ))}
                </Group>
              ) : (
                <T size={12} tone="muted">Vacío</T>
              )}
            </View>
          );
        })}
        <Pill
          small
          label="Borrar tablero"
          onPress={() =>
            Alert.alert('Borrar tablero', `Se borra «${board.name}» con todas sus tareas.`, [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Borrar', style: 'destructive', onPress: () => { removeBoard(board.id); setOpenId(null); } },
            ])
          }
        />
        <Pill small label="← Todos los tableros" onPress={() => setOpenId(null)} />
      </ScrollView>
    </Screen>
  );
}
