/** Hoja que sube desde abajo (diseño A, 2026-12-09): lo que se toca queda cerca del pulgar. */
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SHEET_WIDTH } from '@/lib/layout';
import { Aurora, useGlass } from './glass';

export function Sheet({ open, onClose, children, full }: { open: boolean; onClose: () => void; children: ReactNode; full?: boolean }) {
  const look = useGlass();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const y = useSharedValue(height);
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) setMounted(true);
    y.value = open
      ? withSpring(0, { damping: 22, stiffness: 180, mass: 0.8 })
      : withTiming(height, { duration: 220 });
    if (!open) {
      const t = setTimeout(() => setMounted(false), 230);
      return () => clearTimeout(t);
    }
    // El gesto «atrás» cierra la hoja, no la pantalla.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, height, y, onClose]);

  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  if (!mounted) return null;
  return (
    // En una pantalla ancha la hoja queda centrada en su columna, no estirada de lado a lado.
    <KeyboardAvoidingView behavior="padding" automaticOffset style={{ position: 'absolute', inset: 0, zIndex: 50, alignItems: 'center', justifyContent: 'flex-end' } as object}>
      <Pressable style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)' } as object} onPress={onClose} accessibilityLabel="Cerrar" />
      <Animated.View
        style={[
          {
            width: '100%',
            maxWidth: SHEET_WIDTH,
            ...(full ? { height: '86%' } : { maxHeight: '86%' }),
            backgroundColor: look.base,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderTopWidth: 1,
            borderColor: look.border,
            overflow: 'hidden',
            paddingTop: 8,
            paddingHorizontal: 12,
            paddingBottom: insets.bottom + 8,
          },
          panel,
        ]}
      >
        <Aurora />
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: look.border, marginBottom: 8 }} />
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
