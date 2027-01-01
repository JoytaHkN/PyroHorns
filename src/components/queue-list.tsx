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
  // No hay tope de mensajes en espera (P093): el problema era el espacio. Con varias, o con el teclado abierto, se pliega en UNA línea
  // (cuántas hay y la primera); abierta, se desliza dentro de un tope de la pantalla y cada una ocupa un renglón.
  const many = items.length > 1;
  const folded = !open && (many || typing);
  const toggle = () => setOpen((v) => !v);
  const row = (q: Queued, oneLine: boolean) => {
    const i = items.indexOf(q);
    return (
      <View key={q.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T size={12} tone="muted">{`${i + 1}.`}</T>
        <T size={13} numberOfLines={oneLine ? 1 : 2} maxScale={1.2} style={{ flex: 1 }}>{q.text}</T>
        <Pressable onPress={() => onEdit(q)} accessibilityRole="button" accessibilityLabel={`Editar la instrucción ${i + 1}`} hitSlop={10} style={{ minHeight: 36, justifyContent: 'center' }}>
          <T size={13} maxScale={1.2} style={{ color: pal.ink }}>Editar</T>
        </Pressable>
        <Pressable onPress={() => useQueue.getState().remove(queueKey, q.id)} accessibilityRole="button" accessibilityLabel={`Quitar la instrucción ${i + 1}`} hitSlop={10} style={{ minHeight: 36, minWidth: 28, alignItems: 'center', justifyContent: 'center' }}>
          <T size={13} tone="muted">✕</T>
        </Pressable>
      </View>
    );
  };
  const title = `En espera (${items.length})${paused ? ' · en pausa' : ''}`;

  // Una sola línea: «En espera (N) · 1. lo primero · ▾». Tocarla abre la lista completa.
  if (folded && many) {
    return (
      <Glass style={{ borderRadius: 16, paddingHorizontal: 10, paddingVertical: 2 }}>
        <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: false }} accessibilityLabel={`${title}. Tocar para ver la lista`} hitSlop={6} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T size={12} weight="semibold">{title}</T>
          <T size={12} tone="muted" numberOfLines={1} maxScale={1.2} style={{ flex: 1 }}>{items[0]?.text ?? ''}</T>
          <T size={12} weight="semibold">▾</T>
        </Pressable>
      </Glass>
    );
  }

  const shown = folded ? items.slice(0, 1) : items;
  const oneLine = folded || items.length > 3;
  return (
    <Glass style={{ borderRadius: 16, padding: 8, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <T size={12} weight="semibold">{title}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {paused ? (
            <Pressable onPress={() => useQueue.getState().pause(queueKey, false)} accessibilityRole="button" hitSlop={8}>
              <T size={12} weight="semibold">Reanudar</T>
            </Pressable>
          ) : null}
          {many ? (
            <Pressable onPress={() => items.forEach((q) => useQueue.getState().remove(queueKey, q.id))} accessibilityRole="button" accessibilityLabel="Quitar todas las instrucciones en espera" hitSlop={8}>
              <T size={12} tone="muted">Quitar todas</T>
            </Pressable>
          ) : null}
          {many ? (
            <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Plegar la lista" hitSlop={8}>
              <T size={12} weight="semibold">▴</T>
            </Pressable>
          ) : null}
        </View>
      </View>
      {open ? (
        <ScrollView style={{ maxHeight: height * (typing ? 0.16 : 0.3) }} nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 4 }}>
          {shown.map((q) => row(q, oneLine))}
        </ScrollView>
      ) : (
        <View style={{ gap: 4 }}>{shown.map((q) => row(q, oneLine))}</View>
      )}
    </Glass>
  );
}
