/**
 * P096: el reproductor de un video didáctico dentro de la app. Es la misma página que graba el .mp4 (`lib/video/pagina.ts`), en un WebView;
 * con la voz encendida, la app lee en voz alta cada escena cuando la página avisa que empieza.
 */
import { createElement, useEffect, useMemo, useRef } from 'react';
import type { ComponentType } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import type { Diagrama, Guion } from '@/lib/video/guion';
import { accionDeAviso, type Aviso } from '@/lib/video/avisos';
import { paginaVideo } from '@/lib/video/pagina';
import { useVideoEstilo } from '@/store/video-estilo';
import { speakText, stopSpeaking } from '@/lib/voice/speak';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;
const BASE = 'https://video.local/';

export function ReproductorVideo({ guion, diagrama, titulo, conVoz, alto }: { guion: Guion; diagrama?: Diagrama | null; titulo: string; conVoz: boolean; alto: number }) {
  const { width } = useWindowDimensions();
  // El video es 9:16 y la página reserva 70 px para sus botones: el marco mide justo lo que dibuja, sin franjas negras a los lados.
  const alto2 = Math.min(alto, ((width - 32) * 16) / 9 + 70);
  const ancho = Math.floor(((alto2 - 70) * 9) / 16);
  const estilo = useVideoEstilo((s) => s.estilo);
  const html = useMemo(() => paginaVideo({ guion, diagrama: diagrama ?? null, modo: 'app', titulo, estilo }), [guion, diagrama, titulo, estilo]);
  const voz = useRef(conVoz);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const callar = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    stopSpeaking();
  };
  const recibir = (texto: string) => {
    let a: Aviso;
    try {
      a = JSON.parse(texto) as Aviso;
    } catch {
      return;
    }
    const { decir, callar: parar } = accionDeAviso(a, voz.current);
    if (parar) callar();
    for (const d of decir) {
      if (d.en <= 0) speakText(d.texto);
      else timers.current.push(setTimeout(() => speakText(d.texto), d.en * 1000));
    }
  };
  useEffect(() => {
    voz.current = conVoz;
    if (!conVoz) callar();
  }, [conVoz]);
  useEffect(() => () => callar(), []);
  // En la versión web (escritorio) la página vive en un iframe y avisa con postMessage.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const f = (e: MessageEvent) => typeof e.data === 'string' && recibir(e.data);
    window.addEventListener('message', f);
    return () => window.removeEventListener('message', f);
  }, []);
  return (
    <View style={{ height: alto2, width: ancho, alignSelf: 'center', borderRadius: 20, overflow: 'hidden', backgroundColor: '#0E0E10' }}>
      {Platform.OS === 'web' ? (
        createElement('iframe', { srcDoc: html, sandbox: 'allow-scripts', style: { flex: 1, border: 0, width: '100%', height: '100%' } })
      ) : (
        <WebView
          source={{ html, baseUrl: BASE }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          allowFileAccess={false}
          mediaPlaybackRequiresUserAction
          style={{ flex: 1, backgroundColor: '#0E0E10' }}
          onMessage={(e: { nativeEvent: { data: string } }) => recibir(e.nativeEvent.data)}
          onShouldStartLoadWithRequest={(r: { url: string }) => r.url.startsWith(BASE) || r.url === 'about:blank'}
        />
      )}
    </View>
  );
}
