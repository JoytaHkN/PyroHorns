/** La barra de abajo (diseño A): volver o nueva conversación y el menú, donde llega el pulgar. */
import { router, usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLayout } from '@/theme/use-layout';
import { usePalette, useScheme } from '@/theme/use-palette';
import { tabIdFor } from '@/lib/tab-routing';
import { Desenfoque, useGlass } from './glass';
import { Icon, type IconName } from './icons';
import { PlasmaGradient } from './plasma';
import { T } from './text';

export { tabIdFor } from '@/lib/tab-routing';

export function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const look = useGlass();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      // P116: 48 dp de alto (zona táctil mínima) y sin encogerse: con letra grande «Volver» se veía «Volve».
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, minHeight: 48, borderRadius: 999, backgroundColor: look.chip, paddingHorizontal: 18, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={18} />
      <T size={13} weight="semibold" numberOfLines={1} maxScale={1.3} noWordBreak>
        {label}
      </T>
    </Pressable>
  );
}

/** En las pantallas que no son el chat: volver a la izquierda, menú a la derecha. */
export function BackBar({ onMenu }: { onMenu: () => void }) {
  const path = usePathname();
  const { sidebar } = useLayout();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chat'));
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 6 }}>
      {path === '/chat' ? <View /> : <BarButton icon="back" label="Volver" onPress={back} />}
      {sidebar ? null : <BarButton icon="menu" label="Menú" onPress={onMenu} />}
    </View>
  );
}

/** Los 4 accesos principales compartidos por TabBar y SidebarNav. */
const TAB_ITEMS = [
  { id: 'chat', icon: 'chat' as IconName, label: 'Chat', route: '/chat' as const },
  { id: 'projects', icon: 'folder' as IconName, label: 'Proyectos', route: '/projects' as const },
  { id: 'explorar', icon: 'sliders' as IconName, label: 'Explorar', route: '/explorar' as const },
  { id: 'profile', icon: 'spark' as IconName, label: 'Perfil', route: '/mi-perfil' as const },
] as const;

/**
 * Barra de navegación principal (Plasma Design System 2.0, Fase 1). Se muestra en los 4 accesos principales;
 * se oculta en tablet cuando el sidebar ya está visible.
 */
export function TabBar({ insetBottom = 0 }: { insetBottom?: number }) {
  const pal = usePalette();
  const look = useGlass();
  const scheme = useScheme();
  const pathname = usePathname();
  const active = tabIdFor(pathname);
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(10, insetBottom), paddingTop: 8 }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'center',
          width: '100%',
          maxWidth: 420,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: look.border,
          borderTopColor: look.shine,
          backgroundColor: look.desenfoque ? (scheme === 'dark' ? 'rgba(28,28,34,0.34)' : 'rgba(255,255,255,0.42)') : scheme === 'dark' ? 'rgba(28,28,34,0.88)' : 'rgba(255,255,255,0.82)',
          paddingHorizontal: 4,
          paddingVertical: 6,
          gap: 2,
          boxShadow: `0 10px 28px rgba(0,0,0,${scheme === 'dark' ? '0.28' : '0.10'})`,
          overflow: 'hidden',
        }}
      >
        <Desenfoque radius={999} />
        {TAB_ITEMS.map((item) => {
          const isActive = active === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => router.navigate(item.route)}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: isActive }}
              hitSlop={4}
              style={({ pressed }) => ({
                flex: 1,
                alignItems: 'center',
                gap: 2,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: isActive ? (scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.72)') : 'transparent',
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <Icon name={item.icon} size={20} plasma={isActive} color={isActive ? undefined : pal.muted} />
              <T size={10} tone={isActive ? 'ink' : 'muted'} weight={isActive ? 'semibold' : 'regular'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxScale={1.2}>
                {item.label}
              </T>
              {isActive ? (
                <View style={{ boxShadow: `0 0 10px ${pal.glow}` }}>
                  <PlasmaGradient style={{ width: 16, height: 3, borderRadius: 2 }} />
                </View>
              ) : (
                <View style={{ width: 16, height: 3 }} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Franja de accesos rápidos en el sidebar de tablet: los 4 accesos principales visibles por encima del historial. */
export function SidebarNav() {
  const pal = usePalette();
  const look = useGlass();
  const pathname = usePathname();
  const active = tabIdFor(pathname);
  return (
    <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: look.border, paddingBottom: 8, marginBottom: 4 }}>
      {TAB_ITEMS.map((item) => {
        const isActive = active === item.id;
        return (
          <Pressable
            key={item.id}
            onPress={() => router.navigate(item.route)}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4, opacity: pressed ? 0.65 : 1 })}
          >
            <Icon name={item.icon} size={18} plasma={isActive} color={isActive ? undefined : pal.muted} />
            <T size={9} tone={isActive ? 'ink' : 'muted'} weight={isActive ? 'semibold' : 'regular'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxScale={1.25}>
              {item.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
