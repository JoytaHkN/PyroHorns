import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { LineaTiempoProyecto } from '@/components/linea-tiempo-proyecto';
import { Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { cardsIn, COLUMNS, iconoTipo, lineaTiempo, progress, sumarDias, summary, TIPOS, type Card, type Column, type TipoTarjeta } from '@/lib/proyectos';
import { uid } from '@/store/chat';
import { useProyectos } from '@/store/proyectos';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const today = () => new Date().toISOString().slice(0, 10);
const bonita = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });

function Ficha({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 11, paddingVertical: 6 }}>
      <T size={12} weight={on ? 'semibold' : 'regular'} maxFontSizeMultiplier={1.3}>{label}</T>
    </Pressable>
  );
}

/** P058 B: elegir un día sin teclado: la fecha y botones para moverla; «Quitar» la deja vacía. */
function DiaSelector({ titulo, valor, onCambio, base }: { titulo: string; valor: string | undefined; onCambio: (d: string | undefined) => void; base: string }) {
  const pal = usePalette();
  const boton = (label: string, f: () => void) => (
    <Pressable onPress={f} accessibilityRole="button" accessibilityLabel={`${titulo}: ${label}`} hitSlop={10} style={({ pressed }) => ({ borderRadius: 10, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 9, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
      <T size={12} weight="semibold" maxFontSizeMultiplier={1.2}>{label}</T>
    </Pressable>
  );
  return (
    <View style={{ gap: 6 }}>
      <T size={12} weight="semibold">{titulo}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <View style={{ minWidth: 104, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: pal.surface2 }}>
          <T size={13} weight={valor ? 'semibold' : 'regular'} tone={valor ? 'text' : 'muted'}>{valor ? bonita(valor) : 'Sin fecha'}</T>
        </View>
        {valor ? (
          <>
            {boton('−1', () => onCambio(sumarDias(valor, -1)))}
            {boton('+1', () => onCambio(sumarDias(valor, 1)))}
            {boton('+7', () => onCambio(sumarDias(valor, 7)))}
            {boton('Quitar', () => onCambio(undefined))}
          </>
        ) : (
          <>
            {boton('Hoy', () => onCambio(base))}
            {boton('Mañana', () => onCambio(sumarDias(base, 1)))}
            {boton('En una semana', () => onCambio(sumarDias(base, 7)))}
          </>
        )}
      </View>
    </View>
  );
}

/** Tableros de tareas (Pendiente → Haciendo → Hecho), locales y sin cuenta; con línea de tiempo y unidos a proyectos del Taller. */
export default function Proyectos() {
  const pal = usePalette();
  const { tablero } = useLocalSearchParams<{ tablero?: string }>();
  const { boards, createBoard, removeBoard, add, move, remove, update } = useProyectos();
  const [openId, setOpenId] = useState<string | null>(tablero ?? null);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [tipoNueva, setTipoNueva] = useState<TipoTarjeta>('tarea');
  const [vista, setVista] = useState<'tablero' | 'tiempo'>('tablero');
  const [editId, setEditId] = useState<string | null>(null);
  useEffect(() => {
    if (tablero) setOpenId(tablero);
  }, [tablero]);
  const board = boards.find((b) => b.id === openId) ?? null;
  const editando: Card | undefined = board?.cards.find((c) => c.id === editId);
  const linea = useMemo(() => (board ? lineaTiempo(board.cards, today()) : null), [board]);
  const input = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  if (!board) {
    return (
      <Screen keyboard>
        <BackHeader title="Tableros" subtitle="Tareas, fallos e ideas, sin servidor ni cuenta" />
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {boards.length ? (
            <Group>
              {boards.map((b, i) => (
                <Item key={b.id} first={i === 0} icon="note" title={`${b.proyecto ? '🔗 ' : ''}${b.name}`} subtitle={summary(b, today())} onPress={() => setOpenId(b.id)} />
              ))}
            </Group>
          ) : (
            <T size={13} tone="muted">Aún no tienes tableros. Crea el primero abajo, o desde el menú de un proyecto del Taller («Tablero del proyecto»).</T>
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

  const nombreProyecto = board.proyecto?.split('/').filter(Boolean).pop();
  const anadir = () => {
    if (!title.trim()) return;
    add(board.id, { id: uid(), title: title.trim(), createdAt: Date.now(), ...(tipoNueva !== 'tarea' ? { tipo: tipoNueva } : {}) });
    setTitle('');
  };

  return (
    <Screen keyboard>
      <BackHeader title={board.name} subtitle={summary(board, today())} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {board.proyecto ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 10 }}>
            <T size={12} style={{ flex: 1 }}>{`🔗 Unido al proyecto «${nombreProyecto}» del Taller`}</T>
            <Pill small label="Abrir" onPress={() => router.push({ pathname: '/taller-chat', params: { path: board.proyecto!, name: nombreProyecto ?? '' } })} />
          </View>
        ) : null}
        <ProgressBar value={progress(board)} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Ficha label="▦ Tablero" on={vista === 'tablero'} onPress={() => setVista('tablero')} />
          <Ficha label="▬ Línea de tiempo" on={vista === 'tiempo'} onPress={() => setVista('tiempo')} />
        </View>
        <TextInput value={title} onChangeText={setTitle} placeholder={`Nuevo: ${TIPOS.find((t) => t.key === tipoNueva)!.label.toLowerCase()}`} placeholderTextColor={pal.muted} style={input} accessibilityLabel="Nueva tarjeta" onSubmitEditing={anadir} />
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {TIPOS.map((t) => (
            <Ficha key={t.key} label={`${t.icono} ${t.label}`} on={tipoNueva === t.key} onPress={() => setTipoNueva(t.key)} />
          ))}
          <View style={{ flex: 1 }} />
          <Pill small primary label="Añadir" onPress={anadir} />
        </View>

        {vista === 'tiempo' && linea ? (
          <View style={{ gap: 6 }}>
            <LineaTiempoProyecto linea={linea} onAbrir={setEditId} />
            <T size={11} tone="muted">
              {`Gris = hecha · azul = haciendo · color = pendiente · borde rojo = vencida.${linea.sinFechas ? ` ${linea.sinFechas} ${linea.sinFechas === 1 ? 'tarjeta no tiene' : 'tarjetas no tienen'} fechas: ${linea.sinFechas === 1 ? 'tócala' : 'tócalas'} en el tablero para ponérselas.` : ''}`}
            </T>
          </View>
        ) : (
          COLUMNS.map((col) => {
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
                        title={`${iconoTipo(c.tipo)} ${c.title}`}
                        subtitle={[c.start ? `desde ${bonita(c.start)}` : '', c.due ? `para el ${bonita(c.due)}${c.column !== 'hecho' && c.due < today() ? ' · vencida' : ''}` : '', c.note ?? ''].filter(Boolean).join(' · ') || undefined}
                        onPress={() => setEditId(c.id)}
                      />
                    ))}
                  </Group>
                ) : (
                  <T size={12} tone="muted">Vacío</T>
                )}
              </View>
            );
          })
        )}
        <Pill
          small
          label="Borrar tablero"
          onPress={() =>
            Alert.alert('Borrar tablero', `Se borra «${board.name}» con todas sus tarjetas.`, [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Borrar', style: 'destructive', onPress: () => { removeBoard(board.id); setOpenId(null); } },
            ])
          }
        />
        <Pill small label="← Todos los tableros" onPress={() => setOpenId(null)} />
      </ScrollView>

      <Sheet open={!!editando} onClose={() => setEditId(null)}>
        {editando ? (
          <View style={{ gap: 12, paddingBottom: 8 }}>
            <TextInput
              value={editando.title}
              onChangeText={(t) => update(board.id, editando.id, { title: t })}
              onEndEditing={() => (editando.title.trim() ? undefined : update(board.id, editando.id, { title: 'Sin título' }))}
              style={[input, { fontSize: 16, fontFamily: fonts.uiSemi }]}
              accessibilityLabel="Título"
            />
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {TIPOS.map((t) => (
                <Ficha key={t.key} label={`${t.icono} ${t.label}`} on={(editando.tipo ?? 'tarea') === t.key} onPress={() => update(board.id, editando.id, { tipo: t.key === 'tarea' ? undefined : t.key })} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {COLUMNS.map((c) => (
                <Ficha key={c.key} label={c.label} on={editando.column === c.key} onPress={() => update(board.id, editando.id, { column: c.key as Column })} />
              ))}
            </View>
            <DiaSelector
              titulo="Inicio"
              valor={editando.start}
              base={today()}
              onCambio={(d) => {
                // El fin no puede quedar antes del inicio: se mueve con él y se dice.
                if (d && editando.due && editando.due < d) {
                  update(board.id, editando.id, { start: d, due: d });
                  Alert.alert('Fin movido', 'El fin quedaba antes del inicio, así que se puso el mismo día.');
                } else update(board.id, editando.id, { start: d });
              }}
            />
            <DiaSelector
              titulo="Fin (día límite)"
              valor={editando.due}
              base={editando.start ?? today()}
              onCambio={(d) => {
                if (d && editando.start && d < editando.start) {
                  update(board.id, editando.id, { due: editando.start });
                  Alert.alert('Fin movido', 'El fin no puede ser antes del inicio: se puso el mismo día.');
                } else update(board.id, editando.id, { due: d });
              }}
            />
            <TextInput
              value={editando.note ?? ''}
              onChangeText={(t) => update(board.id, editando.id, { note: t || undefined })}
              placeholder="Nota (opcional)"
              placeholderTextColor={pal.muted}
              multiline
              style={[input, { minHeight: 64, textAlignVertical: 'top' }]}
              accessibilityLabel="Nota"
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill
                small
                danger
                label="Borrar"
                onPress={() => {
                  setEditId(null);
                  remove(board.id, editando.id);
                }}
              />
              {editando.column !== 'hecho' ? <Pill small label="Avanzar →" onPress={() => move(board.id, editando.id, 1)} /> : null}
              <View style={{ flex: 1 }}>
                <Pill small primary label="Listo" onPress={() => setEditId(null)} />
              </View>
            </View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
