/**
 * Reordenar arrastrando: una fila por nota y un asa ☰ a la derecha; se arrastra el asa y la fila cambia de lugar mientras la mueves.
 * Filas de altura fija para que el lugar de destino se calcule sin medir. Las fijadas y las sueltas no se mezclan (lo cuida `placeBefore`).
 */
import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { T } from '@/components/text';
import { keepOf } from '@/lib/keep';
import { noteTitle } from '@/lib/notes';
import type { AgendaItem } from '@/types/chat';
import { usePalette } from '@/theme/use-palette';
import { useCardColor } from './colores';

const ROW = 58;

function Row({ note, dragging, y, handle }: { note: AgendaItem; dragging: boolean; y: Animated.Value; handle: object }) {
  const pal = usePalette();
  const bg = useCardColor(keepOf(note).color);
  return (
    <Animated.View style={{ height: ROW, paddingVertical: 4, zIndex: dragging ? 10 : 0, transform: [{ translateY: dragging ? y : 0 }], opacity: dragging ? 0.92 : 1 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: dragging ? 2 : 1, borderColor: dragging ? pal.ink : bg ? 'transparent' : pal.line, backgroundColor: bg ?? pal.bg, paddingLeft: 12 }}>
        <T size={14} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{`${keepOf(note).pinned ? '📌 ' : ''}${noteTitle(note) || (keepOf(note).list ? 'Lista' : 'Sin título')}`}</T>
        <View {...handle} accessibilityRole="button" accessibilityLabel="Arrastrar para mover" style={{ width: 56, height: '100%', alignItems: 'center', justifyContent: 'center' }}>
          <T size={22} tone="muted">☰</T>
        </View>
      </View>
    </Animated.View>
  );
}

export function Ordenar({ notes, onMove, onDragging }: { notes: AgendaItem[]; onMove: (id: string, beforeId: string | null) => void; onDragging: (on: boolean) => void }) {
  const [order, setOrder] = useState(() => notes.map((n) => n.id));
  const [active, setActive] = useState<string | null>(null);
  const y = useRef(new Animated.Value(0)).current;
  // Lo que cambia mientras se arrastra va en una referencia: los manejadores del gesto se crean una sola vez.
  const live = useRef({ order, start: 0, cur: 0, id: '' });
  live.current.order = order;
  const byId = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  const handleFor = (id: string) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const at = live.current.order.indexOf(id);
        live.current = { ...live.current, start: at, cur: at, id };
        y.setValue(0);
        setActive(id);
        onDragging(true);
      },
      onPanResponderMove: (_e, g) => {
        const l = live.current;
        const target = Math.max(0, Math.min(l.order.length - 1, l.start + Math.round(g.dy / ROW)));
        if (target !== l.cur) {
          const next = [...l.order];
          next.splice(l.cur, 1);
          next.splice(target, 0, id);
          l.cur = target;
          l.order = next;
          setOrder(next);
        }
        // La fila sigue al dedo aunque ya haya cambiado de lugar.
        y.setValue(g.dy - (l.cur - l.start) * ROW);
      },
      onPanResponderRelease: () => finish(id),
      onPanResponderTerminate: () => finish(id),
    });

  const finish = (id: string) => {
    const l = live.current;
    y.setValue(0);
    setActive(null);
    onDragging(false);
    if (l.cur !== l.start) onMove(id, l.order[l.cur + 1] ?? null);
  };

  // Un asa por nota, creada una vez.
  const handles = useRef(new Map<string, ReturnType<typeof PanResponder.create>>());
  const handleOf = (id: string) => {
    if (!handles.current.has(id)) handles.current.set(id, handleFor(id));
    return handles.current.get(id)!.panHandlers;
  };

  return (
    <View>
      {order.map((id) => {
        const note = byId.get(id);
        return note ? <Row key={id} note={note} dragging={active === id} y={y} handle={handleOf(id)} /> : null;
      })}
    </View>
  );
}
