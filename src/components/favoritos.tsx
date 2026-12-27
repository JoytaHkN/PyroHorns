/**
 * Favoritos de Explorar: la fila de funciones fijadas bajo el título (con su «＋») y el selector donde se eligen entre todas las de la
 * app. La lógica pura está en `lib/favoritos.ts` y la lista guardada, en `store/favoritos.ts`.
 */
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { desktop } from '@/lib/desktop';
import { favoritasDe, gruposParaElegir } from '@/lib/favoritos';
import { openFiles } from '@/lib/files-app';
import { pressHerramienta, type Herramienta } from '@/lib/herramientas';
import { useFavoritos } from '@/store/favoritos';
import { usePalette } from '@/theme/use-palette';
import { Glass, useGlass } from './glass';
import { Icon } from './icons';
import { SearchBar } from './premium';
import { T } from './text';

/** Una función fijada: al tocarla se abre, igual que desde la lista de Explorar. */
function FavoritoChip({ h }: { h: Herramienta }) {
  const look = useGlass();
  // Las funciones «solo teléfono» se ven atenuadas en el escritorio, como en la lista de Explorar.
  const soloMovil = desktop && h.plataforma === 'movil';
  return (
    <Pressable
      onPress={soloMovil ? undefined : () => pressHerramienta(h, router, { openFiles })}
      disabled={!!soloMovil}
      accessibilityRole="button"
      accessibilityLabel={h.titulo}
      accessibilityHint={soloMovil ? 'Solo en el teléfono' : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: look.border,
        backgroundColor: look.chip,
        paddingVertical: 8,
        paddingHorizontal: 12,
        opacity: soloMovil ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <T size={15}>{h.icono}</T>
      <T size={13} weight="medium" numberOfLines={1} style={{ maxWidth: 170 }}>
        {h.titulo}
      </T>
    </Pressable>
  );
}

/** Los favoritos, uno tras otro (saltan de línea) y al final el «＋» que abre el selector. */
export function FavoritosFila() {
  const pal = usePalette();
  const look = useGlass();
  const ids = useFavoritos((s) => s.ids);
  const [open, setOpen] = useState(false);
  const favoritas = useMemo(() => favoritasDe(ids), [ids]);
  const vacio = favoritas.length === 0;

  return (
    <View style={{ gap: 8, marginBottom: 6 }}>
      <T size={12} weight="semibold" tone="muted">
        Favoritos
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {favoritas.map((h) => (
          <FavoritoChip key={h.id} h={h} />
        ))}
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Agregar o quitar favoritos"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: look.border,
            paddingVertical: 8,
            paddingHorizontal: 12,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon name="plus" size={16} color={pal.muted} />
          {vacio ? (
            <T size={13} weight="medium" tone="muted">
              Agregar favoritos
            </T>
          ) : null}
        </Pressable>
      </View>
      {vacio ? (
        <T size={12} tone="muted">
          Fija aquí las funciones que más usas; las eliges entre todas las de la app.
        </T>
      ) : null}
      <FavoritosSelector visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

type Fila = { tipo: 'categoria'; id: string; nombre: string } | { tipo: 'funcion'; h: Herramienta };

/** Una función del selector: se marca o se desmarca con un toque. */
function FilaFuncion({ h, on, onPress }: { h: Herramienta; on: boolean; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={h.titulo}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 11,
        paddingHorizontal: 4,
        borderTopWidth: 1,
        borderTopColor: pal.line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T size={18} style={{ width: 28 }}>
        {h.icono}
      </T>
      <T size={14} weight={on ? 'semibold' : 'regular'} numberOfLines={1} style={{ flex: 1 }}>
        {h.titulo}
      </T>
      <T size={16} style={{ opacity: on ? 1 : 0.3 }}>
        ⭐
      </T>
    </Pressable>
  );
}

/** Todas las funciones de la app, por categoría y con buscador; cada toque agrega o quita un favorito. */
function FavoritosSelector({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const ids = useFavoritos((s) => s.ids);
  const toggle = useFavoritos((s) => s.toggle);
  const [query, setQuery] = useState('');
  const filas = useMemo<Fila[]>(
    () =>
      gruposParaElegir(query).flatMap((g): Fila[] => [
        { tipo: 'categoria', id: g.categoria.id, nombre: g.categoria.nombre },
        ...g.items.map((h): Fila => ({ tipo: 'funcion', h })),
      ]),
    [query],
  );
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
      <Pressable onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 }}>
        {/* El toque dentro de la tarjeta no la cierra. */}
        <Glass style={{ borderRadius: 20, maxHeight: '85%' }}>
          <Pressable onPress={() => undefined} style={{ padding: 14, gap: 8, flexShrink: 1 }}>
            <T weight="semibold">Favoritos</T>
            <T size={12} tone="muted">
              Toca una función para ponerla o quitarla. Las elegidas salen en Explorar, bajo el título.
            </T>
            <View style={{ flexDirection: 'row' }}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar funciones" />
            </View>
            <FlatList
              data={filas}
              extraData={ids}
              keyExtractor={(f) => (f.tipo === 'categoria' ? `c:${f.id}` : `f:${f.h.id}`)}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, flexShrink: 1 }}
              ListEmptyComponent={
                <T size={13} tone="muted" style={{ paddingVertical: 12 }}>
                  Sin resultados
                </T>
              }
              renderItem={({ item }) =>
                item.tipo === 'categoria' ? (
                  <T size={12} weight="semibold" tone="muted" style={{ paddingTop: 12, paddingBottom: 4 }}>
                    {item.nombre}
                  </T>
                ) : (
                  <FilaFuncion h={item.h} on={ids.includes(item.h.id)} onPress={() => toggle(item.h.id)} />
                )
              }
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <Button variant="ghost" onPress={close}>
                <Button.Label>Listo</Button.Label>
              </Button>
            </View>
          </Pressable>
        </Glass>
      </Pressable>
    </Modal>
  );
}
