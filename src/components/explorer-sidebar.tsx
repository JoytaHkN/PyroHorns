/** Sidebar colapsable con acordeón de 3 niveles para Explorar. */
import { useCallback, useState } from 'react';
import { LayoutAnimation, Platform, Pressable, ScrollView, UIManager, View } from 'react-native';
import { router } from 'expo-router';
import { Glass } from '@/components/glass';
import { Icon } from '@/components/icons';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';
import { desktop } from '@/lib/desktop';
import { accionesHerramienta } from '@/lib/herramientas-acciones';
import { CATEGORIAS, porCategoria, pressHerramienta, type Categoria, type Herramienta } from '@/lib/herramientas';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const CAT_ICON: Record<Categoria, string> = {
  ia: '🤖',
  desarrollo: '🛠️',
  aprendizaje: '📚',
  productividad: '✅',
  multimedia: '🎬',
  seguridad: '🔒',
  conectividad: '🔗',
  archivos: '📁',
  sistema: '⚙️',
  medicion: '📏',
};

function SidebarCategory({ cat, expanded, onToggle, onSelect, activeId }: {
  cat: { id: Categoria; nombre: string };
  expanded: boolean;
  onToggle: () => void;
  onSelect: (h: Herramienta) => void;
  activeId: string | null;
}) {
  const pal = usePalette();
  const items = porCategoria(cat.id);
  if (items.length === 0) return null;

  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: pressed ? pal.surface2 : expanded ? pal.surface : 'transparent',
        })}
      >
        <T size={18} style={{ width: 28 }}>{CAT_ICON[cat.id]}</T>
        <T weight="semibold" size={14} style={{ flex: 1, color: pal.text }}>{cat.nombre}</T>
        <T size={12} style={{ color: pal.muted, transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}>▸</T>
      </Pressable>

      {expanded && items.map((h) => {
        const soloMovil = desktop && h.plataforma === 'movil';
        const isActive = activeId === h.id;
        return (
          <Pressable
            key={h.id}
            onPress={soloMovil ? undefined : () => onSelect(h)}
            accessibilityRole="button"
            accessibilityLabel={h.titulo}
            disabled={!!soloMovil}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 8,
              paddingLeft: 40,
              paddingRight: 12,
              borderRadius: 10,
              backgroundColor: isActive ? pal.ink + '22' : pressed ? pal.surface2 : 'transparent',
              opacity: soloMovil ? 0.4 : 1,
            })}
          >
            <T size={15} style={{ width: 24 }}>{h.icono}</T>
            <T size={13} style={{ flex: 1, color: isActive ? pal.ink : pal.text }} numberOfLines={1}>
              {h.titulo}
            </T>
            {isActive && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: pal.ink }} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ExplorerSidebar({ visible, onClose, activeId }: {
  visible: boolean;
  onClose: () => void;
  activeId: string | null;
}) {
  const pal = usePalette();
  // Ninguna categoría arranca desplegada: cada una se abre solo cuando se la toca (pedido del usuario, 2026-12-27).
  const [expanded, setExpanded] = useState<Categoria | null>(null);

  const toggle = useCallback((id: Categoria) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => (prev === id ? null : id));
  }, []);

  const select = useCallback((h: Herramienta) => {
    pressHerramienta(h, router, accionesHerramienta);
    onClose();
  }, [onClose]);

  if (!visible) return null;

  return (
    <Glass style={{ flex: 1, borderRadius: 0, borderRightWidth: 1, borderColor: pal.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 }}>
        <T weight="bold" size={16} style={{ color: pal.text }}>Explorar</T>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cerrar panel"
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 4 })}
        >
          <Icon name="close" size={18} color={pal.muted} />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 32, gap: 2 }}
        showsVerticalScrollIndicator={false}
      >
        {CATEGORIAS.map((cat) => (
          <SidebarCategory
            key={cat.id}
            cat={cat}
            expanded={expanded === cat.id}
            onToggle={() => toggle(cat.id)}
            onSelect={select}
            activeId={activeId}
          />
        ))}
      </ScrollView>
    </Glass>
  );
}
