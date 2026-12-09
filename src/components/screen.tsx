import { StatusBar } from 'expo-status-bar';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette, useScheme } from '@/theme/use-palette';
import { BackBar } from './bottom-bar';
import { Aurora, Sheen, useGlass } from './glass';
import { Menu } from './menu';
import { PlasmaGradient } from './plasma';
import { Icon } from './icons';
import { T } from './text';

/** Contenedor de pantalla: fondo de vidrio (P42), safe area, barra de estado. */
export function Screen({ children, scroll = false, bar = true }: { children: ReactNode; scroll?: boolean; bar?: boolean }) {
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const pal = usePalette();
  const look = useGlass();
  const scheme = useScheme();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 12 }}>
      {children}
    </ScrollView>
  ) : (
    children
  );
  return (
    <View style={{ flex: 1, backgroundColor: pal.page, alignItems: 'center' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 720, backgroundColor: look.base, paddingTop: insets.top }}>
        <Aurora />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        {bar ? (
          <>
            <View style={{ flex: 1 }}>{body}</View>
            <View style={{ paddingBottom: Math.max(6, insets.bottom) }}>
              <BackBar onMenu={() => setMenu(true)} />
            </View>
            <Menu open={menu} onClose={closeMenu} />
          </>
        ) : (
          body
        )}
      </View>
    </View>
  );
}

/** Botón redondo con relieve (barra superior del mockup). */
export function RoundButton({
  icon,
  onPress,
  label,
  plasma,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  onPress?: () => void;
  label: string;
  plasma?: boolean;
}) {
  const look = useGlass();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'transparent',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: look.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Sheen />
      <Icon name={icon} size={20} plasma={plasma} />
    </Pressable>
  );
}

/** Título de la pantalla, compacto: «volver» está abajo, en la barra. */
export function BackHeader({ title, right, subtitle }: { title: string; right?: ReactNode; subtitle?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="bold" size={22}>
          {title}
        </T>
        {subtitle ? (
          <T size={12} tone="muted">
            {subtitle}
          </T>
        ) : null}
        {/* Trazo de fuego bajo el título: el acento de marca, como en el orbe. */}
        <PlasmaGradient style={{ width: 32, height: 3, borderRadius: 2 }} />
      </View>
      {right}
    </View>
  );
}
