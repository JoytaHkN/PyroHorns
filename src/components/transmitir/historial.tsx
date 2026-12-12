/** Historial de Transmitir con el punto donde ibas, y los favoritos. */
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Group, Item, SectionLabel } from '@/components/list';
import { Tile3D } from '@/components/icons';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { clock } from '@/lib/cast-plan';
import { fraction, resumeFrom } from '@/lib/stream';
import { uid } from '@/store/chat';
import { useCast } from '@/store/cast';
import { useCastLibrary, type HistoryEntry } from '@/store/cast-library';

export function Historial() {
  const cast = useCast();
  const { history, favorites } = useCastLibrary();
  const watch = (h: Pick<HistoryEntry, 'uri' | 'name' | 'mime'>) => {
    if (!cast.device) return Alert.alert('Falta la tele', 'Ve a la pestaña Cola, busca televisores y elige uno.');
    const item = { id: uid(), name: h.name, uri: h.uri, mime: h.mime };
    cast.add([item]);
    void cast.playAt(useCast.getState().queue.findIndex((q) => q.uri === h.uri)).catch((e: unknown) => Alert.alert('No se pudo transmitir', e instanceof Error ? e.message : 'Inténtalo otra vez.'));
  };
  return (
    <View style={{ gap: 10 }}>
      {favorites.length ? (
        <>
          <SectionLabel>Favoritos</SectionLabel>
          <Group>
            {favorites.map((f, i) => (
              <Item key={f.uri} first={i === 0} icon="note" tile={<Tile3D emoji="★" size={36} />} title={f.name} subtitle="Toca para verlo · mantén pulsado para quitarlo" onPress={() => watch(f)} onLongPress={() => useCastLibrary.getState().toggleFavorite(f)} />
            ))}
          </Group>
        </>
      ) : null}
      <SectionLabel>Visto hace poco</SectionLabel>
      {history.length ? (
        <>
          <Group>
            {history.map((h, i) => {
              const from = resumeFrom(h);
              return (
                <Item
                  key={h.uri}
                  first={i === 0}
                  icon="note"
                  tile={<Tile3D emoji={h.mime.startsWith('image/') ? '🖼️' : h.mime.startsWith('audio/') ? '🎵' : '🎞️'} size={36} />}
                  title={h.name}
                  subtitle={`${new Date(h.at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}${h.duration ? ` · ${Math.round(fraction(h) * 100)} %` : ''}${from ? ` · sigue en ${clock(from)}` : ''}`}
                  onPress={() => watch(h)}
                  onLongPress={() => Alert.alert(h.name, undefined, [
                    { text: favorites.some((f) => f.uri === h.uri) ? 'Quitar de favoritos' : 'Guardar en favoritos', onPress: () => useCastLibrary.getState().toggleFavorite(h) },
                    { text: 'Olvidar', style: 'destructive', onPress: () => useCastLibrary.getState().forget(h.uri) },
                    { text: 'Cancelar', style: 'cancel' },
                  ])}
                />
              );
            })}
          </Group>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Borrar el historial" soft onPress={() => useCastLibrary.getState().clearHistory()} />
          </View>
          <T size={11} tone="muted">Al volver a ver algo, sigue donde lo dejaste (si pasaste los 15 segundos y no estabas al final). Los archivos del teléfono solo se vuelven a abrir si siguen en el mismo lugar.</T>
        </>
      ) : (
        <T size={13} tone="muted">Aquí aparece lo que transmitas.</T>
      )}
    </View>
  );
}
