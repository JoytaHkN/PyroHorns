/**
 * Vista previa de un cambio (pedido del 2026-12-30): la maqueta HTML que el agente dejó en el proyecto (el Plan del Método de
 * proyecto o cualquier propuesta en el Taller) se ve aquí, antes de aprobar. Solo se abren archivos .html dentro del proyecto;
 * la página corre aislada y sus enlaces se abren en el navegador.
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { createElement, useEffect, useRef, useState, type ComponentType } from 'react';
import { Linking, Platform, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { fitPage, paginaInteractiva, vistaEscritorio } from '@/lib/artifact-fit';
import { hostPath } from '@/lib/attachments';
import { rutaVistaPrevia } from '@/lib/bloques-chat';

const BASE = 'https://vista-previa.local/';
const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;

export default function VistaPrevia() {
  const { path = '', file = '' } = useLocalSearchParams<{ path: string; file: string }>();
  const rel = rutaVistaPrevia(file, path);
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastOpen = useRef(0);
  // P068: las páginas interactivas (3D, animaciones) se ven tal cual y, por defecto, como en un computador.
  const interactiva = html !== null && paginaInteractiva(html);
  const [escritorio, setEscritorio] = useState<boolean | null>(null);
  const ancha = escritorio ?? interactiva;
  const pagina = html === null ? '' : ancha ? vistaEscritorio(html) : interactiva ? html : fitPage(html);
  useEffect(() => {
    if (!rel || !path) return setError('La ruta de la vista previa no es un archivo .html del proyecto.');
    const f = new File(`file://${hostPath(path, linuxState('debian').workspace)}/${rel}`);
    if (!f.exists) return setError(`Aún no existe «${rel}». Pídele al agente que cree la maqueta.`);
    void f.text().then(setHtml, () => setError('No se pudo abrir la vista previa.'));
  }, [path, rel]);
  return (
    <Screen>
      <BackHeader
        title="Vista previa"
        subtitle={rel ?? file}
        right={html !== null ? <Chip label={ancha ? '📱 Teléfono' : '🖥 Escritorio'} soft onPress={() => setEscritorio(!ancha)} /> : undefined}
      />
      {error ? (
        <View style={{ padding: 16 }}>
          <T tone="muted">{error}</T>
        </View>
      ) : (
        <View style={{ flex: 1, margin: 8, borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' }}>
          {html === null ? null : Platform.OS === 'web' ? (
            createElement('iframe', { srcDoc: pagina, sandbox: 'allow-scripts', style: { flex: 1, border: 0, width: '100%', height: '100%' } })
          ) : (
            <WebView
              key={ancha ? 'escritorio' : 'telefono'}
              source={{ html: pagina, baseUrl: BASE }}
              scalesPageToFit
              setBuiltInZoomControls={ancha}
              setDisplayZoomControls={false}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
              allowFileAccess={false}
              style={{ flex: 1 }}
              onShouldStartLoadWithRequest={(r: { url: string }) => {
                // La maqueta la escribe el agente: dentro solo se carga ella misma; un enlace web se abre fuera, como mucho uno
                // cada 3 s (una página que redirige sola no abre el navegador en bucle), y otros esquemas (intent:, content:…) no.
                if (r.url.startsWith(BASE) || r.url === 'about:blank') return true;
                const now = Date.now();
                if (/^https?:/.test(r.url) && now - lastOpen.current > 3000) {
                  lastOpen.current = now;
                  void Linking.openURL(r.url);
                }
                return false;
              }}
            />
          )}
        </View>
      )}
    </Screen>
  );
}
