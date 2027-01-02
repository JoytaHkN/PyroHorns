/** Piezas del cuadro de escribir, iguales en el chat y en el Taller: todo va dentro de una sola caja. */
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Modal, Platform, Pressable, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@/theme/tokens';
import { usePalette, useScheme, useTheme } from '@/theme/use-palette';
import { Glass, useGlass } from './glass';
import { ColorTile, Icon, type IconName } from './icons';
import { PlasmaGradient } from './plasma';
import { T } from './text';
import { useSinTapar } from './use-sin-tapar';

export function ComposerShell({ children }: { children: ReactNode }) {
  const pal = usePalette();
  // P124: si el teclado dejó la caja debajo de él, se sube lo que falte (ver `useSinTapar`).
  const { ref, extra, onLayout } = useSinTapar();
  return (
    <View ref={ref} collapsable={false} onLayout={onLayout} style={{ paddingBottom: extra }}>
      <Glass unclipped style={{ margin: 8, marginTop: 2, borderRadius: 28, padding: 10, gap: 6, boxShadow: `0 8px 28px ${pal.glow}, 0 2px 8px rgba(0,0,0,0.25)` }}>
        {children}
      </Glass>
    </View>
  );
}

export function useComposerInput(): TextStyle {
  const pal = usePalette();
  return {
    color: pal.text,
    fontFamily: fonts.ui,
    fontSize: 16,
    maxHeight: 140,
    minHeight: 40,
    paddingHorizontal: 6,
    paddingVertical: 4,
    textAlignVertical: 'top',
    // Solo en la web: en Android React Native avisa en cada arranque («Could not parse OutlineStyle:none»).
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  };
}

export function AddButton({ open, onPress }: { open: boolean; onPress: () => void }) {
  const look = useGlass();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Archivo, cámara, galería y más" accessibilityState={{ expanded: open }} hitSlop={6} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: look.chip }}>
      <Icon name={open ? 'close' : 'plus'} size={20} />
    </Pressable>
  );
}

export interface MenuOption {
  emoji: string;
  label: string;
  run: () => void;
}

/** El menú flotante del «+»; `null` es una línea de separación. */
export function AttachMenu({ visible, onClose, options }: { visible: boolean; onClose: () => void; options: (MenuOption | null)[] }) {
  const look = useGlass();
  const insets = useSafeAreaInsets();
  const colorScheme = useScheme();
  const [keyboardH, setKeyboardH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardH(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardH(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  // Opaco: con transparencia, el texto de la conversación se mezclaba con las opciones.
  const menuBg = colorScheme === 'dark' ? 'rgb(24,24,30)' : 'rgb(246,242,244)';
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Cerrar el menú">
        <Glass unclipped style={{ position: 'absolute', left: 14, bottom: insets.bottom + 62 + keyboardH, minWidth: 190, borderRadius: 18, paddingVertical: 6, backgroundColor: menuBg }}>
          {options.map((o, i) =>
            o ? (
              <Pressable key={o.label} onPress={() => { onClose(); o.run(); }} accessibilityRole="button" accessibilityLabel={o.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 13 }}>
                <T size={20}>{o.emoji}</T>
                <T size={16}>{o.label}</T>
              </Pressable>
            ) : (
              <View key={`l${i}`} style={{ height: 1, backgroundColor: look.border, marginHorizontal: 12, marginVertical: 2 }} />
            ),
          )}
        </Glass>
      </Pressable>
    </Modal>
  );
}

export function MicButton({ listening, working, onPress }: { listening: boolean; working?: boolean; onPress: () => void }) {
  const pal = usePalette();
  const look = useGlass();
  return (
    <Pressable hitSlop={12} onPress={onPress} accessibilityRole="button" accessibilityLabel={listening ? 'Terminar de dictar' : 'Dictar por voz'} accessibilityState={{ selected: listening }} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? look.chip : 'transparent' }}>
      {working ? <ActivityIndicator color={pal.ink} /> : listening ? <Icon name="stop" size={20} plasma /> : <ColorTile name="mic" size={34} />}
    </Pressable>
  );
}

/** Enviar, poner en la lista o detener. */
export function SendButton({ icon, label, onPress, dim }: { icon: IconName; label: string; onPress: () => void; dim?: boolean }) {
  const theme = useTheme();
  const pal = usePalette();
  return (
    // P10: se ve de 40 dp, pero se toca en 48 dp (mínimo recomendado por Android).
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => ({ opacity: dim ? 0.45 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.93 : 1 }] })}>
      <PlasmaGradient style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', boxShadow: `0 4px 18px ${pal.glow}, inset 0 1px 0 rgba(255,255,255,0.28)` }}>
        <Icon name={icon} size={20} color={theme.onPlasma} strokeWidth={2.4} />
      </PlasmaGradient>
    </Pressable>
  );
}
