import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { desktop } from '@/lib/desktop';
import { openFiles } from '@/lib/files-app';
import { CATEGORIAS, buscarHerramientas, porCategoria, pressHerramienta, type Herramienta } from '@/lib/herramientas';
import { SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { ExplorerSidebar } from '@/components/explorer-sidebar';
import { Icon } from '@/components/icons';
import { T } from '@/components/text';
import { TileGrid, type Tile } from '@/components/tiles';
import { useGlass } from '@/components/glass';
import { usePalette } from '@/theme/use-palette';
import { fonts } from '@/theme/tokens';

function toTile(h: Herramienta): Tile {
  const soloMovil = desktop && h.plataforma === 'movil';
  return {
    key: h.id,
    emoji: h.icono,
    label: h.titulo,
    onPress: soloMovil ? () => {} : () => pressHerramienta(h, router, { openFiles }),
    opacity: soloMovil ? 0.4 : undefined,
    hint: soloMovil ? 'Solo en el telefono' : undefined,
  };
}

export default function Explorar() {
  const pal = usePalette();
  const look = useGlass();
  const [q, setQ] = useState('');
  const { width } = useWindowDimensions();
  const cols: 3 | 4 = width >= 400 ? 4 : 3;
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const term = q.trim();
  const filtered = term ? buscarHerramientas(term) : null;

  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  const isWide = width >= 700;

  return (
    <Screen tabs>
      <BackHeader title="Explorar" />
      <View style={{ flex: 1 }}>
        {/* Contenido principal */}
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
          {/* Barra de búsqueda + toggle sidebar */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={toggleSidebar}
              accessibilityRole="button"
              accessibilityLabel={sidebarOpen ? 'Cerrar panel lateral' : 'Abrir panel lateral'}
              hitSlop={4}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: sidebarOpen ? pal.ink + '22' : look.chip,
                borderWidth: 1,
                borderColor: sidebarOpen ? pal.ink + '44' : look.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Icon name="menu" size={18} color={sidebarOpen ? pal.ink : pal.muted} />
            </Pressable>
            <View
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: look.chip, borderRadius: 14, borderWidth: 1, borderColor: look.border, paddingHorizontal: 12 }}
            >
              <Icon name="search" size={18} color={pal.muted} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Buscar funciones"
                accessibilityLabel="Buscar funciones"
                placeholderTextColor={pal.muted}
                style={{ flex: 1, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 8, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) } as object}
              />
            </View>
          </View>

          {filtered ? (
            filtered.length === 0 ? (
              <T size={13} tone="muted">Sin resultados</T>
            ) : (
              <TileGrid items={filtered.map(toTile)} columns={3} />
            )
          ) : (
            <>
              {CATEGORIAS.map((cat) => {
                const items = porCategoria(cat.id);
                if (items.length === 0) return null;
                return (
                  <View key={cat.id}>
                    <SectionLabel>{cat.nombre}</SectionLabel>
                    <TileGrid items={items.map(toTile)} columns={cols} />
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>

        {/* Sidebar overlay: en móvil se superpone, en tablet se pone al lado */}
        {sidebarOpen && !isWide && (
          <Pressable onPress={closeSidebar} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }}>
            <Pressable onPress={undefined} style={{ width: Math.min(300, width * 0.8), height: '100%' }}>
              <ExplorerSidebar visible onClose={closeSidebar} activeId={null} />
            </Pressable>
          </Pressable>
        )}
        {sidebarOpen && isWide && (
          <View style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 300 }}>
            <ExplorerSidebar visible onClose={closeSidebar} activeId={null} />
          </View>
        )}
      </View>
    </Screen>
  );
}
