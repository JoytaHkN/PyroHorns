/**
 * P068, etapa 2: una página de las habilidades de animación dentro de una tarjeta (diagramas de seecode, explicaciones animadas,
 * simuladores 3D), con «⛶ Ampliar» que la abre en la vista previa a pantalla completa.
 */
import { router } from 'expo-router';
import { createElement, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { dibujarDiagrama, existe, leerPagina } from '@/lib/animacion-run';
import { rutaDiagrama, type SpecSeecode } from '@/lib/animacion';
import { Chip } from './premium';
import { T } from './text';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;
const BASE = 'https://vista-previa.local/';
/** Cuánto tiene que quedarse quieto el diagrama antes de dibujarlo con seecode. */
const ESPERA_MS = 1500;

/** Abre la página (ruta de Debian) en la vista previa. */
export function ampliar(ruta: string): void {
  const corte = ruta.lastIndexOf('/');
  router.push({ pathname: '/vista-previa', params: { path: ruta.slice(0, corte), file: ruta.slice(corte + 1) } });
}

export function PaginaAnimada({ ruta, alto = 380, pie }: { ruta: string; alto?: number; pie?: ReactNode }) {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    setHtml(null);
    setError(false);
    void leerPagina(ruta).then((t) => vivo && (t ? setHtml(t) : setError(true)));
    return () => {
      vivo = false;
    };
  }, [ruta]);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ height: alto, borderRadius: 16, overflow: 'hidden', backgroundColor: '#fff' }}>
        {error ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <T size={12} tone="muted">No se pudo abrir la página.</T>
          </View>
        ) : html === null ? null : Platform.OS === 'web' ? (
          createElement('iframe', { srcDoc: html, sandbox: 'allow-scripts', style: { flex: 1, border: 0, width: '100%', height: '100%' } })
        ) : (
          <WebView
            source={{ html, baseUrl: BASE }}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            nestedScrollEnabled
            setSupportMultipleWindows={false}
            allowFileAccess={false}
            style={{ flex: 1 }}
            // Dentro de la tarjeta solo se carga la propia página; los enlaces no se siguen (para eso está «Ampliar»).
            onShouldStartLoadWithRequest={(r: { url: string }) => r.url.startsWith(BASE) || r.url === 'about:blank'}
          />
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <Chip label="⛶ Ampliar" soft onPress={() => ampliar(ruta)} />
        {pie}
      </View>
    </View>
  );
}

/**
 * Un diagrama dibujado con seecode (animado y explorable). Mientras se dibuja, o si seecode no está instalado o Debian no responde,
 * se ve `simple` (el dibujo propio de la app); se puede volver a él con «Ver simple».
 */
export function DiagramaAnimado({ spec, simple, alto = 380 }: { spec: SpecSeecode | null; simple: ReactNode; alto?: number }) {
  const clave = useMemo(() => (spec ? JSON.stringify(spec) : ''), [spec]);
  const [ruta, setRuta] = useState<string | null>(null);
  const [verSimple, setVerSimple] = useState(false);
  useEffect(() => {
    let vivo = true;
    setRuta(null);
    if (!spec) return;
    // Ya dibujado: al momento. Si no, espera a que el texto deje de cambiar (en el chat llega letra a letra).
    const ya = rutaDiagrama(spec);
    if (existe(ya)) {
      setRuta(ya);
      return;
    }
    const t = setTimeout(() => void dibujarDiagrama(spec).then((r) => vivo && setRuta(r)), ESPERA_MS);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // `clave` resume `spec`: así no se vuelve a dibujar en cada render del chat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  if (!ruta) return <>{simple}</>;
  if (verSimple)
    return (
      <View style={{ gap: 6 }}>
        {simple}
        <View style={{ flexDirection: 'row' }}>
          <Chip label="🎞 Ver animado" soft onPress={() => setVerSimple(false)} />
        </View>
      </View>
    );
  return <PaginaAnimada ruta={ruta} alto={alto} pie={<Chip label="Ver simple" soft onPress={() => setVerSimple(true)} />} />;
}
