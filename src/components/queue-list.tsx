/** La lista de espera de un chat: lo que se escribió mientras trabajaba, en orden. Se edita o se quita antes de que salga. */
import { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useQueue, type Queued } from '@/store/queue';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { T } from './text';
import { useKeyboardOpen } from './use-keyboard-open';

const EMPTY: Queued[] = [];

export function QueueList({ queueKey, onEdit }: { queueKey: string; onEdit: (item: Queued) => void }) {
  const pal = usePalette();
  const items = useQueue((s) => s.items[queueKey]) ?? EMPTY;
  const paused = useQueue((s) => !!s.paused[queueKey]);
  const [open, setOpen] = useState(false);
  const typing = useKeyboardOpen();
  const { height } = useWindowDimensions();
  if (!items.length) return null;
  // Con varias en espera (o el teclado abierto) la lista se pliega en una línea: antes se llevaba media pantalla y dejaba el cuadro
  // de escribir en un renglón. Abierta, se desliza dentro de un tope de la pantalla.
  const folded = !open && (items.length > 1 || typing);
  const shown = folded ? items.slice(0, 1) : items;
  const rows = shown.map((q) => {
    const i = items.indexOf(q);
    return (
      <View key={q.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T size={12} tone="muted">{`${i + 1}.`}</T>
        <T size={13} numberOfLines={folded ? 1 : 2} maxScale={1.2} style={{ flex: 1 }}>{q.text}</T>
        <Pressable onPress={() => onEdit(q)} accessibilityRole="button" accessibilityLabel={`Editar la instrucción ${i + 1}`} hitSlop={10} style={{ minHeight: 36, justifyContent: 'center' }}>
          <T size={13} maxScale={1.2} style={{ color: pal.ink }}>Editar</T>
        </Pressable>
        <Pressable onPress={() => useQueue.getState().remove(queueKey, q.id)} accessibilityRole="button" accessibilityLabel={`Quitar la instrucción ${i + 1}`} hitSlop={10} style={{ minHeight: 36, minWidth: 28, alignItems: 'center', justifyContent: 'center' }}>
          <T size={13} tone="muted">✕</T>
        </Pressable>
      </View>
    );
  });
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
      {open && !typing ? <ScrollView style={{ maxHeight: height * 0.3 }} nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 4 }}>{rows}</ScrollView> : <View style={{ gap: 4 }}>{rows}</View>}
      {items.length > 1 && !typing ? (
        <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
          <T size={12} weight="semibold">{open ? 'Ver menos ▴' : `Ver las ${items.length} ▾`}</T>
        </Pressable>
      ) : null}
    </Glass>
  );
}
