import { useBannerSpace } from '@/store/banner-space';
import { StatusBar } from 'expo-status-bar';
import { usePathname } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/theme/use-layout';
import { useScheme } from '@/theme/use-palette';
import { historyShownAt, useUi } from '@/store/ui';
import { BackBar, TabBar, SidebarNav } from './bottom-bar';
import { FondoProvider, Sheen, useGlass } from './glass';
import { Menu, MenuContent } from './menu';
import { PlasmaGradient } from './plasma';
import { Icon } from './icons';
import { T } from './text';

const nothing = () => {};

/**
 * Contenedor de pantalla: fondo de vidrio (P42), safe area, barra de estado. En una pantalla ancha el menú queda fijo a la
 * izquierda y el contenido se centra; `side={false}` lo quita (inicio, terminal, modo de voz) y `fill` usa todo el ancho.
 */
export function Screen({ children, scroll = false, bar = true, side = true, fill = false, keyboard = false, tabs = false }: { children: ReactNode; scroll?: boolean; bar?: boolean; side?: boolean; fill?: boolean; keyboard?: boolean; tabs?: boolean }) {
  // Historial de conversaciones (hoja): su estado vive en `store/ui` para que también lo abran el Chat y la pestaña Chat.
  const pathname = usePathname();
  const menu = useUi((st) => historyShownAt(st.historyAt, pathname));
  const closeMenu = useUi((st) => st.closeHistory);
  const openMenu = () => useUi.getState().openHistory(pathname);
  const look = useGlass();
  const scheme = useScheme();
  const insets = useSafeAreaInsets();
  const banner = useBannerSpace((st) => st.height);
  const layout = useLayout();
  const sidebar = side && layout.sidebar;
  // Tableta con barra de tareas: Android no siempre la cuenta en los márgenes y tapa lo de abajo; si no avisa, se deja sitio.
  const taskbar = layout.sidebar && insets.bottom === 0 ? 48 : 0;
  const body = scroll ? (
    <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: insets.bottom + 32, gap: 16 }}>
      {children}
    </ScrollView>
  ) : (
    children
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: look.base, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: taskbar }}>
      <FondoProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {sidebar ? (
        <View style={{ width: layout.sidebarWidth, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8, paddingHorizontal: 12, borderRightWidth: 1, borderColor: look.border }}>
          {tabs ? <SidebarNav /> : null}
          <MenuContent open onClose={nothing} />
        </View>
      ) : null}
      {/* La columna conserva su sitio al aparecer o quitarse el menú: así no se pierde lo que hay dentro al girar. */}
      <View key="content" style={{ flex: 1, alignItems: 'center', paddingTop: insets.top + banner }}>
        <View style={{ flex: 1, width: '100%', ...(fill ? {} : { maxWidth: layout.contentWidth }) }}>
          {tabs ? (
            <>
              {/* `keyboard`: pantallas con campos de texto; el contenido se encoge y el campo que se escribe queda a la vista. */}
              <KeyboardAvoidingView behavior="padding" automaticOffset enabled={keyboard} style={{ flex: 1 }}>{body}</KeyboardAvoidingView>
              {!sidebar ? <TabBar insetBottom={insets.bottom} /> : <View style={{ height: insets.bottom }} />}
              <Menu open={menu} onClose={closeMenu} />
            </>
          ) : bar ? (
            <>
              <KeyboardAvoidingView behavior="padding" automaticOffset enabled={keyboard} style={{ flex: 1 }}>{body}</KeyboardAvoidingView>
              <View style={{ paddingBottom: Math.max(6, insets.bottom) }}>
                <BackBar onMenu={openMenu} />
              </View>
              <Menu open={menu} onClose={closeMenu} />
            </>
          ) : (
            body
          )}
        </View>
      </View>
      </FondoProvider>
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
        width: 48,
        height: 48,
        borderRadius: 24,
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 8 }}>
      <View style={{ flex: 1, gap: 4 }}>
        {/* Con algo a la derecha (un buscador) y letra muy grande, el título se encoge en vez de partirse a media palabra. */}
        <T weight="bold" size={30} maxScale={1.45} {...(right ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.55 } : { numberOfLines: 2 })}>
          {title}
        </T>
        {subtitle ? (
          <T size={13} tone="muted" numberOfLines={2} maxScale={1.3}>
            {subtitle}
          </T>
        ) : null}
        {/* Trazo de fuego bajo el título: el acento de marca, como en el orbe. */}
        <PlasmaGradient style={{ width: 42, height: 3, borderRadius: 2, marginTop: 2 }} />
      </View>
      {right}
    </View>
  );
}
