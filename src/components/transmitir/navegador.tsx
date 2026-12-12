/** Navegador de Transmitir (como el de PlayBridge): abres una página y los videos y audios que trae aparecen para enviarlos a la tele. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { addDetected, DETECT_SCRIPT, mimeOfUrl, nameOfUrl, type Detected } from '@/lib/stream';
import { uid } from '@/store/chat';
import { useCast } from '@/store/cast';
import { useCastLibrary } from '@/store/cast-library';
import { usePalette } from '@/theme/use-palette';

/** Lo que se escribe en la barra: una dirección, o palabras que se buscan en DuckDuckGo. */
export const toAddress = (text: string): string => {
  const t = text.trim();
  if (/^https:\/\//i.test(t)) return t;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t)) return `https://${t}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(t)}`;
};

export function Navegador() {
  const pal = usePalette();
  const cast = useCast();
  const favorites = useCastLibrary((s) => s.favorites);
  const [text, setText] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [found, setFound] = useState<Detected[]>([]);
  const [reload, setReload] = useState(0);

  const itemOf = (d: Detected) => ({ id: uid(), name: d.title ? `${d.title.slice(0, 50)}` : nameOfUrl(d.url), uri: d.url, mime: mimeOfUrl(d.url) ?? (d.kind === 'audio' ? 'audio/mpeg' : 'video/mp4') });
  const sendNow = (d: Detected) => {
    if (!cast.device) return Alert.alert('Falta la tele', 'Ve a la pestaña Cola, busca televisores y elige uno.');
    const item = itemOf(d);
    cast.add([item]);
    const index = useCast.getState().queue.findIndex((q) => q.uri === item.uri);
    void cast.playAt(index).catch((e: unknown) => Alert.alert('No se pudo transmitir', e instanceof Error ? e.message : 'Inténtalo otra vez.'));
  };

  return (
    <View style={{ gap: 10 }}>
      <TextField value={text} onChange={setText} label="Dirección o búsqueda" placeholder="https://… o palabras para buscar" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pill small primary label="Ir" onPress={() => (setFound([]), setUrl(toAddress(text)))} />
        {url ? <Pill small label="Recargar" onPress={() => (setFound([]), setReload((n) => n + 1))} /> : null}
        {url ? <Pill small label="Cerrar" onPress={() => (setUrl(null), setFound([]))} /> : null}
      </View>
      {url ? (
        <View style={{ height: 380, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: pal.line }}>
          <WebView
            key={`${url}-${reload}`}
            source={{ uri: url }}
            originWhitelist={['https://*']}
            injectedJavaScript={DETECT_SCRIPT}
            onMessage={(e: WebViewMessageEvent) => setFound((list) => addDetected(list, e.nativeEvent.data))}
            onNavigationStateChange={(s: { url?: string }) => s.url && s.url !== url && setText(s.url)}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            mixedContentMode="never"
          />
        </View>
      ) : (
        <T size={13} tone="muted">Abre una página con un video y toca reproducir: los enlaces que la página pida aparecen abajo para enviarlos a la tele.</T>
      )}
      {url ? (
        found.length ? (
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
        ) : (
          <T size={12} tone="muted">Todavía no se detectó ningún video. Dale reproducir en la página. Algunas páginas protegidas o con reproductor propio (blob) solo se ven dentro de ellas.</T>
        )
      ) : null}
    </View>
  );
}
