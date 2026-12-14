/** Los medios encontrados en una página (en el navegador o al escanear): enviar a la tele, a la cola o a favoritos. */
import { Pressable, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { mimeOfUrl, nameOfUrl, type Detected } from '@/lib/stream';
import { errorSummary } from '@/lib/log';
import { uid } from '@/store/chat';
import { useCast } from '@/store/cast';
import { useCastLibrary } from '@/store/cast-library';

const itemOf = (d: Detected) => ({ id: uid(), name: d.title ? `${d.title.slice(0, 50)}` : nameOfUrl(d.url), uri: d.url, mime: mimeOfUrl(d.url) ?? (d.kind === 'audio' ? 'audio/mpeg' : 'video/mp4') });

export function Hallazgos({ found }: { found: Detected[] }) {
  const cast = useCast();
  const favorites = useCastLibrary((s) => s.favorites);
  const sendNow = (d: Detected) => {
    if (!cast.device) return Alert.alert('Falta la tele', 'Ve a la pestaña Cola, busca televisores y elige uno.');
    const item = itemOf(d);
    cast.add([item]);
    const index = useCast.getState().queue.findIndex((q) => q.uri === item.uri);
    void cast.playAt(index).catch((e: unknown) => Alert.alert('No se pudo transmitir', e instanceof Error ? e.message : errorSummary(e)));
  };
  return (
    <View style={{ gap: 8 }}>
      <T weight="semibold">{`Encontrado (${found.length})`}</T>
      {found.map((d) => (
        <Glass key={d.url} raised style={{ borderRadius: 16, padding: 12, gap: 6 }}>
          <T size={13} weight="semibold" numberOfLines={1}>{d.title || nameOfUrl(d.url)}</T>
          <T size={11} tone="muted" numberOfLines={1}>{d.url}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pressable onPress={() => sendNow(d)} accessibilityRole="button"><Chip label="📺 Enviar a la tele" /></Pressable>
            <Chip label="＋ Cola" soft onPress={() => cast.add([itemOf(d)])} />
            <Chip label={favorites.some((f) => f.uri === d.url) ? '★' : '☆'} soft onPress={() => useCastLibrary.getState().toggleFavorite(itemOf(d))} />
          </View>
        </Glass>
      ))}
    </View>
  );
}
