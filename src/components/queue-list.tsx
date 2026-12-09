/** La lista de espera de un chat: lo que se escribió mientras trabajaba, en orden. Se edita o se quita antes de que salga. */
import { Pressable, View } from 'react-native';
import { useQueue, type Queued } from '@/store/queue';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { T } from './text';

const EMPTY: Queued[] = [];

export function QueueList({ queueKey, onEdit }: { queueKey: string; onEdit: (item: Queued) => void }) {
  const pal = usePalette();
  const items = useQueue((s) => s.items[queueKey]) ?? EMPTY;
  const paused = useQueue((s) => !!s.paused[queueKey]);
  if (!items.length) return null;
  return (
    <Glass style={{ borderRadius: 16, padding: 8, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T size={12} weight="semibold">{`En espera (${items.length})${paused ? ' · en pausa' : ''}`}</T>
        {paused ? (
          <Pressable onPress={() => useQueue.getState().pause(queueKey, false)} accessibilityRole="button" hitSlop={8}>
            <T size={12} weight="semibold">Reanudar</T>
          </Pressable>
        ) : null}
      </View>
      {items.map((q, i) => (
        <View key={q.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T size={12} tone="muted">{`${i + 1}.`}</T>
          <T size={13} numberOfLines={2} style={{ flex: 1 }}>{q.text}</T>
          <Pressable onPress={() => onEdit(q)} accessibilityRole="button" accessibilityLabel={`Editar la instrucción ${i + 1}`} hitSlop={8}>
            <T size={13} style={{ color: pal.ink }}>Editar</T>
          </Pressable>
          <Pressable onPress={() => useQueue.getState().remove(queueKey, q.id)} accessibilityRole="button" accessibilityLabel={`Quitar la instrucción ${i + 1}`} hitSlop={8}>
            <T size={13} tone="muted">✕</T>
          </Pressable>
        </View>
      ))}
    </Glass>
  );
}
