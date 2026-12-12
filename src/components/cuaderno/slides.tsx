/** Presentación a pantalla completa (como la de better-vault): una diapositiva por vez, con las notas del presentador. */
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import type { Slide } from '@/lib/cuaderno';
import { usePalette } from '@/theme/use-palette';

export function Presenter({ slides, title, onClose }: { slides: Slide[]; title: string; onClose: () => void }) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(0);
  const [notes, setNotes] = useState(false);
  const slide = slides[at]!;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: pal.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingHorizontal: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T size={12} tone="muted" numberOfLines={1} style={{ flex: 1 }}>{`${title} · ${at + 1} de ${slides.length}`}</T>
          <Pill small label="Cerrar" onPress={onClose} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
          <T size={30} weight="bold">{slide.title}</T>
          {slide.points.map((p, i) => (
            <T key={i} size={20}>{`• ${p}`}</T>
          ))}
          {notes && slide.notes ? <T size={14} tone="muted">{`Notas: ${slide.notes}`}</T> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <Pill label="‹ Anterior" onPress={at ? () => setAt(at - 1) : undefined} />
          <Pressable onPress={() => setNotes(!notes)} accessibilityRole="button" hitSlop={8}>
            <T size={13} weight="semibold">{notes ? 'Ocultar notas' : 'Ver notas'}</T>
          </Pressable>
          <Pill primary label="Siguiente ›" onPress={at + 1 < slides.length ? () => setAt(at + 1) : onClose} />
        </View>
      </View>
    </Modal>
  );
}
