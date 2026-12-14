/** Navegador de Transmitir (como el de PlayBridge): abres una página y los videos y audios que trae aparecen para enviarlos a la tele. */
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { TextField } from '@/components/finanzas/ui';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { addDetected, DETECT_SCRIPT, type Detected } from '@/lib/stream';
import { Hallazgos } from './hallazgos';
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
  // Más grande que antes (380): un 60 % de la pantalla, sin llegar a ocuparla toda.
  const boxHeight = Math.max(420, Math.min(680, Math.round(useWindowDimensions().height * 0.6)));
  const [text, setText] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [found, setFound] = useState<Detected[]>([]);
  const [reload, setReload] = useState(0);

  return (
    <View style={{ gap: 10 }}>
      <TextField value={text} onChange={setText} label="Dirección o búsqueda" placeholder="https://… o palabras para buscar" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pill small primary label="Ir" onPress={() => (setFound([]), setUrl(toAddress(text)))} />
        {url ? <Pill small label="Recargar" onPress={() => (setFound([]), setReload((n) => n + 1))} /> : null}
        {url ? <Pill small label="Cerrar" onPress={() => (setUrl(null), setFound([]))} /> : null}
      </View>
      {url ? (
        <View style={{ height: boxHeight, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: pal.line }}>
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
          <Hallazgos found={found} />
        ) : (
          <T size={12} tone="muted">Todavía no se detectó ningún video. Dale reproducir en la página. Algunas páginas protegidas o con reproductor propio (blob) solo se ven dentro de ellas.</T>
        )
      ) : null}
    </View>
  );
}
