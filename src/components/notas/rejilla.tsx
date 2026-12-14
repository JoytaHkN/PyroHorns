/** Las tarjetas en dos columnas (cada una se acomoda donde hay más lugar, como en Keep) o en una sola lista. */
import { View } from 'react-native';
import { keepOf } from '@/lib/keep';
import type { AgendaItem } from '@/types/chat';
import { NoteCard } from './tarjeta';

/** Una idea de la altura de una tarjeta, para repartirlas parejo. */
const weight = (n: AgendaItem): number => {
  const k = keepOf(n);
  return 2 + (n.title ? 1.5 : 0) + (k.list ? Math.min(8, k.list.length) * 1.1 : Math.min(10, n.text.length / 38)) + (k.labels?.length || k.remind ? 1 : 0);
};

/** Reparte en `columns` columnas, de la que menos pesa, sin cambiar el orden en que se leen. */
export function columnsOf(notes: AgendaItem[], columns: number): AgendaItem[][] {
  const out: AgendaItem[][] = Array.from({ length: columns }, () => []);
  const heights = Array.from({ length: columns }, () => 0);
  for (const n of notes) {
    const at = heights.indexOf(Math.min(...heights));
    out[at]!.push(n);
    heights[at]! += weight(n);
  }
  return out;
}

export function Rejilla({
  notes,
  layout,
  selected,
  trashNote,
  onPress,
  onLongPress,
  onTick,
}: {
  notes: AgendaItem[];
  layout: 'cuadricula' | 'lista';
  selected: Set<string>;
  trashNote?: (n: AgendaItem) => string;
  onPress: (n: AgendaItem) => void;
  onLongPress: (n: AgendaItem) => void;
  onTick: (n: AgendaItem, itemId: string) => void;
}) {
  const cols = columnsOf(notes, layout === 'lista' ? 1 : 2);
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      {cols.map((column, i) => (
        <View key={i} style={{ flex: 1, gap: 10 }}>
          {column.map((n) => (
            <NoteCard key={n.id} note={n} selected={selected.has(n.id)} {...(trashNote ? { trashNote: trashNote(n) } : {})} onPress={() => onPress(n)} onLongPress={() => onLongPress(n)} onTick={(id) => onTick(n, id)} />
          ))}
        </View>
      ))}
    </View>
  );
}
