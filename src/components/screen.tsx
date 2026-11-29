import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette, useScheme } from '@/theme/use-palette';
import { Aurora, Sheen, useGlass } from './glass';
import { Icon } from './icons';
import { T } from './text';

/** Contenedor de pantalla: fondo, safe area, barra de estado. `glass`: fondo de luces del aspecto de vidrio (P42). */
export function Screen({ children, scroll = false, glass = false }: { children: ReactNode; scroll?: boolean; glass?: boolean }) {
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
      <View style={{ flex: 1, width: '100%', maxWidth: 720, backgroundColor: glass ? look.base : pal.bg, paddingTop: insets.top }}>
        {glass ? <Aurora /> : null}
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        {body}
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
  glass,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  onPress?: () => void;
  label: string;
  plasma?: boolean;
  glass?: boolean;
}) {
  const pal = usePalette();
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
        backgroundColor: glass ? 'transparent' : pal.surface,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: glass ? look.border : pal.line,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {glass ? <Sheen /> : null}
      <Icon name={icon} size={20} plasma={plasma} />
    </Pressable>
  );
}

/** Barra "volver" + título grande. */
export function BackHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <RoundButton
          icon="back"
          label="Volver"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))}
        />
        {right}
      </View>
      <T weight="bold" size={30} style={{ lineHeight: 38 }}>
        {title}
      </T>
    </View>
  );
}
