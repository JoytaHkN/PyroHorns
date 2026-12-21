/**
 * P85 — Una imagen generada a pantalla completa, para guardarla en la galería o compartirla (pedido del usuario, 2026-12-06).
 * El resultado se escribe aquí mismo: los avisos flotantes quedan detrás de un `Modal`.
 */
import { useState } from 'react';
import { Image, Modal, Pressable, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorSummary } from '@/lib/log';
import { plainPath } from '@/lib/model-files';
import { saveImageToGallery, shareImage } from '@pyrohorns/llama';
import { T } from './text';

const MAX_ZOOM = 5;

/** La imagen con zoom de dos dedos, arrastre y doble toque (acerca o vuelve al tamaño normal). */
function ZoomableImage({ url, alt }: { url: string; alt: string }) {
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const reset = () => {
    'worklet';
    scale.value = withTiming(1);
    tx.value = withTiming(0);
    ty.value = withTiming(0);
  };
  const pinch = Gesture.Pinch()
    .onStart(() => {
      startScale.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = Math.min(MAX_ZOOM, Math.max(0.6, startScale.value * e.scale));
    })
    .onEnd(() => {
      if (scale.value <= 1) reset();
    });
  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = tx.value;
      startY.value = ty.value;
    })
    .onUpdate((e) => {
      // Sin zoom no hay a dónde arrastrar.
      if (scale.value <= 1) return;
      tx.value = startX.value + e.translationX;
      ty.value = startY.value + e.translationY;
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.05) reset();
      else scale.value = withTiming(2.5);
    });
  const gesture = Gesture.Simultaneous(pinch, pan, twice);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ flex: 1 }, style]}>
        <Image source={{ uri: url }} accessibilityLabel={alt || 'Imagen'} style={{ flex: 1 }} resizeMode="contain" />
      </Animated.View>
    </GestureDetector>
  );
}

export function ImageViewer({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('');
  const withGallery = (then: (content: string) => void) =>
    void saveImageToGallery(plainPath(url)).then(then, (e: unknown) => setStatus(`No se pudo: ${errorSummary(e)}`));

  const button = (label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? '#555' : '#2A2A2A' })}
    >
      <T size={14} weight="semibold" style={{ color: '#FFF' }}>
        {label}
      </T>
    </Pressable>
  );

  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      {/* Un Modal de Android es otra ventana: necesita su propia raíz de gestos. */}
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.96)', paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <ZoomableImage url={url} alt={alt} />
        </View>
        {status ? (
          <T size={13} style={{ color: '#FFF', textAlign: 'center', padding: 8 }}>
            {status}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: 8 }}>
          {button('Guardar en galería', () => withGallery(() => setStatus('Guardada en la galería, álbum «PyroHorns».')))}
          {button('Compartir', () => withGallery(shareImage))}
          {button('Cerrar', onClose)}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
