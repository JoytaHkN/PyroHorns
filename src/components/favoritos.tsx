/**
 * Favoritos de Explorar: la fila de funciones fijadas bajo el título (con su «＋») y el selector donde se eligen entre todas las de la
 * app. La lógica pura está en `lib/favoritos.ts` y la lista guardada, en `store/favoritos.ts`.
 */
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { desktop } from '@/lib/desktop';
import { favoritasDe, gruposParaElegir, nombreCorto, rejillaDeAtajos, SALIDA_FILA, TAMANO_ROTULO } from '@/lib/favoritos';
import { accionesHerramienta } from '@/lib/herramientas-acciones';
import { pressHerramienta, type Herramienta } from '@/lib/herramientas';
import { useFavoritos } from '@/store/favoritos';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Glass, useGlass } from './glass';
import { Icon } from './icons';
import { SearchBar } from './premium';
import { T } from './text';

/** Lado del cuadro del icono. */
// La celda sigue midiendo lo que necesita el rótulo, pero el recuadro ocupa más de ella para
// dejar menos aire entre favoritos sin cambiar el número de columnas.
const ICONO = 60;

/** Un nombre bajo el icono: letra del tamaño de Ajustes, hasta dos líneas, centrado y del ancho del acceso (así no parte palabras). */
function Rotulo({ texto, ancho, tenue }: { texto: string; ancho: number; tenue?: boolean }) {
  return (
    <T size={TAMANO_ROTULO} weight="medium" tone={tenue ? 'muted' : 'text'} leading={1.2} maxScale={1.3} numberOfLines={texto.includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ textAlign: 'center', width: ancho }}>
      {texto}
    </T>
  );
}

/** Una función fijada: el icono y su nombre debajo, como un acceso de la pantalla de inicio. */
function FavoritoChip({ h, ancho }: { h: Herramienta; ancho: number }) {
  const look = useGlass();
  // Las funciones «solo teléfono» se ven atenuadas en el escritorio, como en la lista de Explorar.
  const soloMovil = desktop && h.plataforma === 'movil';
  return (
    <Pressable
      onPress={soloMovil ? undefined : () => pressHerramienta(h, router, accionesHerramienta)}
      disabled={!!soloMovil}
      accessibilityRole="button"
      accessibilityLabel={h.titulo}
      accessibilityHint={soloMovil ? 'Solo en el teléfono' : undefined}
      style={({ pressed }) => ({
        alignItems: 'center',
        gap: 2,
        width: ancho,
        opacity: soloMovil ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: ICONO,
          height: ICONO,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: look.border,
          backgroundColor: look.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T size={24} leading={1.2}>
          {h.icono}
        </T>
      </View>
      <Rotulo texto={nombreCorto(h)} ancho={ancho} />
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
  // Los accesos se reparten el ancho de la fila entera (sin huecos): cuántos caben y cuánto mide cada uno sale de lo que mide la fila
  // ya dibujada y del tamaño de letra de Ajustes (con «Enorme» caben menos y más anchos, para que los nombres no se partan).
  const escala = useSettings((s) => s.uiFontScale);
  const [medida, setMedida] = useState(0);
  const { celda: ancho } = rejillaDeAtajos(medida, escala);

  return (
    <View style={{ gap: 4, marginBottom: 2 }}>
      <T size={12} weight="semibold" tone="muted">
        Favoritos
      </T>
      <View
        onLayout={(e) => {
          const ancha = Math.floor(e.nativeEvent.layout.width);
          setMedida((antes) => (antes === ancha ? antes : ancha));
        }}
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', rowGap: 0, marginHorizontal: -SALIDA_FILA }}
      >
        {favoritas.map((h) => (
          <FavoritoChip key={h.id} h={h} ancho={ancho} />
        ))}
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Agregar o quitar favoritos"
          style={({ pressed }) => ({
            alignItems: 'center',
            gap: 2,
            width: ancho,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View
            style={{
              width: ICONO,
              height: ICONO,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: look.border,
              borderStyle: 'dashed',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="plus" size={22} color={pal.muted} />
          </View>
          <Rotulo texto={vacio ? 'Agregar' : 'Editar'} ancho={ancho} tenue />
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
