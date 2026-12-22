/** La barra de abajo (diseño A): volver o nueva conversación y el menú, donde llega el pulgar. */
import { router, usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLayout } from '@/theme/use-layout';
import { usePalette } from '@/theme/use-palette';
import { useGlass } from './glass';
import { Icon, type IconName } from './icons';
import { PlasmaGradient } from './plasma';
import { T } from './text';

export function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const look = useGlass();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: look.chip, paddingHorizontal: 16, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={18} />
      <T size={13} weight="semibold">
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

/** Los 5 accesos principales compartidos por TabBar y SidebarNav. */
const TAB_ITEMS = [
  { id: 'chat', icon: 'chat' as IconName, label: 'Chat', route: '/chat' as const },
  { id: 'projects', icon: 'folder' as IconName, label: 'Proyectos', route: '/projects' as const },
  { id: 'models', icon: 'chip' as IconName, label: 'Modelos', route: '/models' as const },
  { id: 'explorar', icon: 'sliders' as IconName, label: 'Explorar', route: '/explorar' as const },
  { id: 'profile', icon: 'spark' as IconName, label: 'Perfil', route: '/mi-perfil' as const },
] as const;

type TabId = (typeof TAB_ITEMS)[number]['id'];

function tabIdFor(pathname: string): TabId {
  if (pathname === '/models' || pathname === '/modos' || pathname === '/defaults' || pathname === '/benchmark' || pathname === '/modelos-hf') return 'models';
  if (pathname === '/projects' || pathname === '/proyecto-archivos' || pathname === '/taller' || pathname === '/taller-chat' || pathname === '/mis-repos' || pathname === '/mcp-servidores' || pathname === '/opencode-proveedores') return 'projects';
  if (pathname === '/mi-perfil' || pathname === '/perfil-identidad' || pathname === '/perfil-asistente' || pathname === '/perfil-preferencias' || pathname === '/perfil-privacidad' || pathname === '/aprendizaje' || pathname === '/inicio-sesion' || pathname === '/settings' || pathname === '/vpn' || pathname === '/agentes-cli' || pathname === '/cloud' || pathname === '/tareas' || pathname === '/rutinas' || pathname === '/elegir-agente' || pathname === '/defaults') return 'profile';
  if (pathname === '/explorar' || pathname === '/ciberseguridad' || pathname === '/auditoria' || pathname === '/privacidad' || pathname === '/cuadernos' || pathname === '/idiomas' || pathname === '/idioma' || pathname === '/supervivencia' || pathname === '/materia-drive' || pathname === '/agenda' || pathname === '/calendario' || pathname === '/finanzas' || pathname === '/salud' || pathname === '/escaner' || pathname === '/sellos' || pathname === '/transcribir' || pathname === '/transmitir' || pathname === '/compartir-cerca' || pathname === '/fotos-pro' || pathname === '/servidores-modelos' || pathname === '/instalar' || pathname === '/proyectos' || pathname === '/borrar-datos' || pathname === '/descargar-imagenes' || pathname === '/torrents' || pathname === '/modelo3d' || pathname === '/artefactos' || pathname === '/habilidades' || pathname === '/mi-pc' || pathname === '/conectores' || pathname === '/nubes' || pathname === '/uso' || pathname === '/diagnostico' || pathname === '/search' || pathname === '/documentos') return 'explorar';
  return 'chat';
}

/**
 * Barra de navegación principal (Plasma Design System 2.0, Fase 1). Se muestra en los 5 accesos principales;
 * se oculta en tablet cuando el sidebar ya está visible.
 */
export function TabBar({ insetBottom = 0 }: { onMenu?: () => void; insetBottom?: number }) {
  const pal = usePalette();
  const look = useGlass();
  const pathname = usePathname();
  const active = tabIdFor(pathname);
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: look.border, paddingBottom: Math.max(6, insetBottom), paddingTop: 8, backgroundColor: 'rgba(16,16,20,0.92)' }}
    >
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
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2, opacity: pressed ? 0.65 : 1 })}
          >
            <Icon name={item.icon} size={22} plasma={isActive} color={isActive ? undefined : pal.muted} />
            <T size={11} tone={isActive ? 'ink' : 'muted'} weight={isActive ? 'semibold' : 'regular'} numberOfLines={1}>
              {item.label}
            </T>
            {isActive ? (
              <View style={{ boxShadow: `0 0 10px ${pal.glow}` }}>
                <PlasmaGradient style={{ width: 20, height: 3, borderRadius: 2 }} />
              </View>
            ) : (
              <View style={{ width: 20, height: 3 }} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Franja de accesos rápidos en el sidebar de tablet: los 5 accesos principales visibles por encima del historial. */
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
            <T size={9} tone={isActive ? 'ink' : 'muted'} weight={isActive ? 'semibold' : 'regular'} numberOfLines={1}>
              {item.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
