import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { LayoutAnimation, PixelRatio, Platform, Pressable, ScrollView, TextInput, UIManager, useWindowDimensions, View } from 'react-native';
import { desktop } from '@/lib/desktop';
import { accionesHerramienta } from '@/lib/herramientas-acciones';
import { CATEGORIAS, buscarHerramientas, porCategoria, pressHerramienta, type Categoria, type Herramienta } from '@/lib/herramientas';
import { FavoritosFila } from '@/components/favoritos';
import { BackHeader, Screen } from '@/components/screen';
import { Icon } from '@/components/icons';
import { T } from '@/components/text';
import { TileGrid, type Tile } from '@/components/tiles';
import { useGlass } from '@/components/glass';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { fonts } from '@/theme/tokens';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const CAT_ICON: Record<Categoria, string> = {
  ia: '🤖', desarrollo: '🛠️', aprendizaje: '📚', productividad: '✅',
  multimedia: '🎬', seguridad: '🔒', conectividad: '🔗', archivos: '📁', sistema: '⚙️', medicion: '📏',
};

function AccordionCategory({ cat, expanded, onToggle }: {
  cat: { id: Categoria; nombre: string };
  expanded: boolean;
  onToggle: () => void;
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
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: 14,
          backgroundColor: pressed ? pal.surface2 : expanded ? pal.surface : 'transparent',
        })}
      >
        <T size={20} maxScale={1.3} style={{ minWidth: 32, marginRight: 8 }}>{CAT_ICON[cat.id]}</T>
        <T weight="semibold" size={15} style={{ flex: 1, color: pal.text }}>{cat.nombre}</T>
        <T size={13} style={{ color: pal.muted, transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}>▸</T>
      </Pressable>

      {expanded && (
        <View style={{ gap: 1, paddingBottom: 4 }}>
          {items.map((h) => {
            const soloMovil = desktop && h.plataforma === 'movil';
            return (
              <Pressable
                key={h.id}
                onPress={soloMovil ? undefined : () => pressHerramienta(h, router, accionesHerramienta)}
                accessibilityRole="button"
                accessibilityLabel={h.titulo}
                disabled={!!soloMovil}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 10,
                  paddingLeft: 46,
                  paddingRight: 14,
                  borderRadius: 12,
                  backgroundColor: pressed ? pal.surface2 : 'transparent',
                  opacity: soloMovil ? 0.4 : 1,
                })}
              >
                <T size={17} style={{ minWidth: 28, marginRight: 8 }}>{h.icono}</T>
                <T size={14} style={{ flex: 1, color: pal.text }}>{h.titulo}</T>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function toTile(h: Herramienta): Tile {
  const soloMovil = desktop && h.plataforma === 'movil';
  return {
    key: h.id,
    emoji: h.icono,
    label: h.titulo,
    onPress: soloMovil ? () => {} : () => pressHerramienta(h, router, accionesHerramienta),
    opacity: soloMovil ? 0.4 : undefined,
    hint: soloMovil ? 'Solo en el teléfono' : undefined,
  };
}

export default function Explorar() {
  const pal = usePalette();
  const look = useGlass();
  const { width } = useWindowDimensions();
  const fontScale = useSettings((s) => s.uiFontScale);
  const [q, setQ] = useState('');
  // Ninguna categoría arranca desplegada: cada una se abre solo cuando se la toca (pedido del usuario, 2026-12-27).
  const [expanded, setExpanded] = useState<Categoria | null>(null);

  const term = q.trim();
  const filtered = term ? buscarHerramientas(term) : null;

  const toggle = useCallback((id: Categoria) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => (prev === id ? null : id));
  }, []);

  // El buscador va junto al título: ocupa lo que sobra de la fila, sin quitarle sitio a «Explorar» aunque la letra esté en «Enorme».
  const searchWidth = Math.max(140, Math.min(240, width - 42 - Math.round(135 * fontScale * PixelRatio.getFontScale())));

  return (
    <Screen tabs>
      <BackHeader
        title="Explorar"
        right={
          <View
            style={{ width: searchWidth, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: look.chip, borderRadius: 14, borderWidth: 1, borderColor: look.border, paddingHorizontal: 12 }}
          >
            <Icon name="search" size={18} color={pal.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Buscar"
              maxFontSizeMultiplier={1.2}
              accessibilityLabel="Buscar funciones"
              placeholderTextColor={pal.muted}
              style={{ flex: 1, minWidth: 0, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 8, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) } as object}
            />
            {q ? (
              <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Borrar la búsqueda" hitSlop={10} style={{ minWidth: 28, minHeight: 28, alignItems: 'center', justifyContent: 'center' }}>
                <T size={16} tone="muted">✕</T>
              </Pressable>
            ) : null}
          </View>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 6, paddingBottom: 40 }}>
        {/* Donde estaba el buscador: los favoritos y el «＋» para elegirlos entre todas las funciones. Con una búsqueda en curso se ocultan. */}
        {filtered ? null : <FavoritosFila />}

        {filtered ? (
          filtered.length === 0 ? (
            <T size={13} tone="muted" style={{ paddingHorizontal: 4 }}>Sin resultados</T>
          ) : (
            <TileGrid items={filtered.map(toTile)} columns={3} />
          )
        ) : (
          CATEGORIAS.map((cat) => (
            <AccordionCategory
              key={cat.id}
              cat={cat}
              expanded={expanded === cat.id}
              onToggle={() => toggle(cat.id)}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
