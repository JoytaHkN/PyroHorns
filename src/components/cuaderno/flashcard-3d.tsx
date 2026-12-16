/** Tarjeta de estudio con volteo 3D real (perspectiva + rotateY), para usar dentro de deck-review.tsx u otro lugar. */
import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { Glass } from '@/components/glass';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';

export function FlashCard3D({ q, a, category, onFlip }: { q: string; a: string; category?: string; onFlip?: (shown: boolean) => void }) {
  const pal = usePalette();
  const [shown, setShown] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;

  const flip = () => {
    const next = !shown;
    Animated.spring(spin, { toValue: next ? 180 : 0, friction: 8, tension: 10, useNativeDriver: true }).start();
    setShown(next);
    onFlip?.(next);
  };

  const frontRotate = spin.interpolate({ inputRange: [0, 180], outputRange: ['0deg', '180deg'] });
  const backRotate = spin.interpolate({ inputRange: [0, 180], outputRange: ['180deg', '360deg'] });
  const frontOpacity = spin.interpolate({ inputRange: [0, 89, 90, 180], outputRange: [1, 1, 0, 0] });
  const backOpacity = spin.interpolate({ inputRange: [0, 89, 90, 180], outputRange: [0, 0, 1, 1] });

  return (
    <Pressable onPress={flip} accessibilityRole="button" accessibilityLabel={shown ? a : q} style={{ minHeight: 160 }}>
      <Animated.View
        style={[
          styles.face,
          { transform: [{ perspective: 1200 }, { rotateY: frontRotate }], opacity: frontOpacity },
        ]}
      >
        <Glass raised style={styles.card}>
          {category ? <T size={11} tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>{category}</T> : null}
          <T size={18} weight="bold" style={{ textAlign: 'center' }}>{q}</T>
          <T size={11} tone="muted" style={{ position: 'absolute', bottom: 10 }}>Toca para ver la respuesta</T>
        </Glass>
      </Animated.View>
      <Animated.View
        style={[
          styles.face,
          StyleSheet.absoluteFill,
          { transform: [{ perspective: 1200 }, { rotateY: backRotate }], opacity: backOpacity },
        ]}
      >
        <Glass raised style={[styles.card, { backgroundColor: pal.surface2 }]}>
          <T size={16} style={{ textAlign: 'center' }}>{a}</T>
          <T size={11} tone="muted" style={{ position: 'absolute', bottom: 10 }}>Toca para volver</T>
        </Glass>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: { backfaceVisibility: 'hidden' },
  card: { flex: 1, minHeight: 160, borderRadius: 22, padding: 18, gap: 10, alignItems: 'center', justifyContent: 'center' },
});
