/** Panel que entra desde la derecha (la idea de and-code). Se cierra tocando fuera, con ✕ o con «atrás». */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COLOR_ERROR } from '@/theme/tokens';
import { Animated, BackHandler, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette } from '@/theme/use-palette';
import { Tile3D } from './icons';
import { T } from './text';

const WIDTH = 288;

export function SidePanel({ open, onClose, title, footer, children }: { open: boolean; onClose: () => void; title: string; footer?: ReactNode; children: ReactNode }) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) setShown(true);
    Animated.timing(slide, { toValue: open ? 1 : 0, duration: 200, useNativeDriver: true }).start(({ finished }) => finished && !open && setShown(false));
  }, [open, slide]);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);
  if (!shown) return null;
  return (
    <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50 }}>
      <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#000', opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 0.38] }) }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Cerrar el panel" />
      </Animated.View>
      <Animated.View
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: WIDTH, maxWidth: '86%', backgroundColor: pal.bg, borderTopLeftRadius: 26, borderBottomLeftRadius: 26, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [WIDTH, 0] }) }] }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: 1, borderColor: pal.line }}>
          <T weight="bold" size={17} style={{ flex: 1 }}>{title}</T>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={10}>
            <T size={17} tone="muted">✕</T>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingVertical: 6 }}>{children}</ScrollView>
        {footer ? <View style={{ borderTopWidth: 1, borderColor: pal.line, paddingHorizontal: 16, paddingTop: 10, gap: 8 }}>{footer}</View> : null}
      </Animated.View>
    </View>
  );
}

export function PanelRow({ emoji, title, subtitle, onPress, highlight, danger }: { emoji: string; title: string; subtitle?: string; onPress: () => void; highlight?: boolean; danger?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 8, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16, backgroundColor: highlight ? 'rgba(255,106,26,0.16)' : pressed ? pal.surface2 : 'transparent' })}
    >
      <Tile3D emoji={emoji} size={36} />
      <View style={{ flex: 1, gap: 1 }}>
        <T size={14} weight="semibold" style={danger ? { color: COLOR_ERROR } : undefined}>{title}</T>
        {subtitle ? <T size={11} tone="muted" numberOfLines={2}>{subtitle}</T> : null}
      </View>
    </Pressable>
  );
}
