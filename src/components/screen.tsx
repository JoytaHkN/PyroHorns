import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette, useScheme } from '@/theme/use-palette';
import { Aurora, Sheen, useGlass } from './glass';
import { PlasmaGradient } from './plasma';
import { Icon } from './icons';
import { T } from './text';

/** Contenedor de pantalla: fondo de vidrio (P42), safe area, barra de estado. */
export function Screen({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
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

/** Barra "volver" + título grande. */
export function BackHeader({ title, right, subtitle }: { title: string; right?: ReactNode; subtitle?: string }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <RoundButton
          icon="back"
          label="Volver"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))}
        />
        {right}
      </View>
      <View style={{ gap: 4 }}>
        <T weight="bold" size={32} style={{ lineHeight: 40, letterSpacing: -0.5 }}>
          {title}
        </T>
        {subtitle ? (
          <T size={14} tone="muted">
            {subtitle}
          </T>
        ) : null}
        {/* Trazo de fuego bajo el título: el acento de marca, como en el orbe. */}
        <PlasmaGradient style={{ width: 44, height: 4, borderRadius: 2, marginTop: 2 }} />
      </View>
    </View>
  );
}
