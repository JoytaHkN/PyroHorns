/** Una nota como tarjeta (estilo Open Keep): color, fijada, título, texto o lista con casillas, etiquetas y recordatorio. */
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { T } from '@/components/text';
import { when } from '@/lib/assistant/actions';
import { keepOf, progress } from '@/lib/keep';
import { noteTitle } from '@/lib/notes';
import type { AgendaItem } from '@/types/chat';
import { usePalette } from '@/theme/use-palette';
import { useCardColor } from './colores';

const MAX_ITEMS = 8;

export function NoteCard({
  note,
  selected,
  trashNote,
  onPress,
  onLongPress,
  onTick,
}: {
  note: AgendaItem;
  selected: boolean;
  /** En la papelera: se muestra cuánto falta. */
  trashNote?: string;
  onPress: () => void;
  onLongPress: () => void;
  onTick: (itemId: string) => void;
}) {
  const pal = usePalette();
  const k = keepOf(note);
  const bg = useCardColor(k.color);
  const title = note.title?.trim();
  const body = k.list ? '' : note.text.trim();
  const shownList = k.list?.slice(0, MAX_ITEMS) ?? [];
  const hidden = (k.list?.length ?? 0) - shownList.length;
  const done = k.list ? progress(k.list) : null;
  const inner = (
    <View style={{ padding: 14, gap: 8 }}>
      {k.pinned ? <T size={12} style={{ position: 'absolute', right: 10, top: 8 }}>📌</T> : null}
      {title ? <T weight="semibold" size={16} numberOfLines={3} style={{ paddingRight: k.pinned ? 20 : 0 }}>{title}</T> : null}
      {body ? <T size={14} numberOfLines={10} tone={title ? 'text' : 'text'}>{body}</T> : null}
      {k.list ? (
        <View style={{ gap: 4 }}>
          {shownList.map((c) => (
            <Pressable key={c.id} onPress={() => onTick(c.id)} accessibilityRole="checkbox" accessibilityState={{ checked: c.done }} hitSlop={4} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <T size={14}>{c.done ? '☑' : '☐'}</T>
              <T size={14} numberOfLines={2} style={{ flex: 1, textDecorationLine: c.done ? 'line-through' : 'none', opacity: c.done ? 0.55 : 1 }}>{c.text}</T>
            </Pressable>
          ))}
          {hidden > 0 ? <T size={12} tone="muted">{`+ ${hidden} más`}</T> : null}
          {done && done.total ? <T size={11} tone="muted">{`${done.done} de ${done.total}`}</T> : null}
        </View>
      ) : null}
      {!title && !body && !k.list ? <T size={13} tone="muted">Nota vacía</T> : null}
      {k.labels?.length || k.remind || trashNote ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(k.labels ?? []).slice(0, 3).map((l) => (
            <View key={l} style={{ borderRadius: 999, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 8, paddingVertical: 2 }}>
              <T size={11} numberOfLines={1}>{l}</T>
            </View>
          ))}
          {k.remind ? (
            <View style={{ borderRadius: 999, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 8, paddingVertical: 2 }}>
              <T size={11}>{`⏰ ${when(k.remind)}`}</T>
            </View>
          ) : null}
          {trashNote ? <T size={11} tone="muted">{trashNote}</T> : null}
        </View>
      ) : null}
    </View>
  );
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={300} accessibilityRole="button" accessibilityLabel={`${noteTitle(note) || 'Nota'}${selected ? ', seleccionada' : ''}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      {bg ? (
        <View style={{ borderRadius: 18, backgroundColor: bg, borderWidth: selected ? 3 : 1, borderColor: selected ? pal.ink : pal.line, overflow: 'hidden' }}>{inner}</View>
      ) : (
        <Glass raised style={{ borderRadius: 18, borderWidth: selected ? 3 : 0, borderColor: pal.ink, overflow: 'hidden' }}>
          {inner}
        </Glass>
      )}
    </Pressable>
  );
}
