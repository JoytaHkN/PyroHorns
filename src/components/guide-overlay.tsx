/**
 * P99 — Guía de dónde tocar (Autoprueba). Un anillo de fuego que late sobre el botón del paso actual (lo encuentra el control por
 * accesibilidad) y una barra abajo con el paso, «Siguiente» y «Terminar». El anillo no bloquea: se toca el botón de verdad a través
 * de él. Si el botón del paso siguiente ya está a la vista y el actual no, avanza solo. También enseña un momento lo que toca la
 * Autoprueba automática (`showTap`). Sin el control por accesibilidad, solo se ve la barra con el texto.
 */
import { useEffect, useState } from 'react';
import { PixelRatio, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { findTarget } from '@/lib/selftest/guide';
import { useGuide } from '@/store/guide';
import { a11yEnabled, a11yNodes, type A11yNode } from '@pyrohorns/llama';
import { Glass } from './glass';
import { T } from './text';

export function GuideOverlay() {
  const insets = useSafeAreaInsets();
  const { itemId, steps, index, say, flash, next, stop } = useGuide();
  const label = flash ?? (itemId !== null ? steps[index] : undefined);
  const [target, setTarget] = useState<A11yNode | null>(null);
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1.25, { duration: 600 }), -1, true);
  }, [pulse]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 1.6 - pulse.value }));

  // Busca el botón cada medio segundo (las pantallas cambian al tocar).
  useEffect(() => {
    if (!label || !a11yEnabled()) {
      setTarget(null);
      return;
    }
    const tick = () => {
      const nodes = a11yNodes();
      const here = findTarget(nodes, label) ?? null;
      setTarget(here);
      const following = !flash && itemId !== null ? steps[index + 1] : undefined;
      if (!here && following && findTarget(nodes, following)) next();
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [label, flash, itemId, index, steps, next]);

  if (!label && !say) return null;
  const k = PixelRatio.get();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', inset: 0, zIndex: 200 } as object}>
      {target ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: target.x / k - 6,
              top: target.y / k - 6,
              width: target.w / k + 12,
              height: target.h / k + 12,
              borderRadius: 16,
              borderWidth: 3,
              borderColor: '#FF6A1A',
              boxShadow: '0 0 16px rgba(255,106,26,0.9)',
            },
            ring,
          ]}
        />
      ) : null}
      {itemId !== null ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 96 }}>
          <Glass style={{ borderRadius: 16, padding: 12, gap: 6 }}>
            {label ? (
              <T size={13} weight="semibold">
                {`Paso ${index + 1} de ${steps.length}: toca «${label}»${target ? '' : ' (búscalo en pantalla)'}`}
              </T>
            ) : null}
            {say ? <T size={13}>{`🎙 Di: «${say}»`}</T> : null}
            <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'flex-end' }}>
              {steps.length > 1 ? (
                <Pressable onPress={next} accessibilityRole="button" style={{ padding: 4 }}>
                  <T size={13} weight="semibold">Siguiente ›</T>
                </Pressable>
              ) : null}
              <Pressable onPress={stop} accessibilityRole="button" style={{ padding: 4 }}>
                <T size={13} tone="muted">Terminar</T>
              </Pressable>
            </View>
          </Glass>
        </View>
      ) : null}
    </View>
  );
}
