/**
 * Vista previa de cualquier servidor local, dentro de la app: un botón flotante aparece en cuanto un programa levanta su página
 * (IOPaint, Image Extender, el proyecto del Taller, una simulación…) y la abre encima de la pantalla actual.
 */
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as NativeWebView } from 'react-native-webview';
import { addAgentListener } from '@pyrohorns/llama/src/terminal';
import { JOB_PREFIX } from '@/lib/linux-job';
import { localUrlFromLine, shortTitle } from '@/lib/local-preview';
import { previewUrl } from '@/lib/preview';
import { useLocalServers } from '@/store/local-servers';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { T } from './text';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown> & { ref?: Ref<{ reload: () => void }> }>;

function Btn({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: strong ? pal.ink : pal.surface2 }}>
      <T size={13} weight="semibold" style={strong ? { color: pal.bg } : undefined}>{label}</T>
    </Pressable>
  );
}

/** Se monta una vez en la raíz de la app. */
export function LocalPreviewHost() {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const servers = useLocalServers((s) => s.servers);
  const shown = useLocalServers((s) => s.shown);
  const current = servers.find((x) => x.id === shown) ?? null;
  const [input, setInput] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const web = useRef<{ reload: () => void }>(null);
  useEffect(() => {
    setUrl(current?.url ?? null);
    setInput(current?.url ?? '');
  }, [current?.id, current?.url]);

  // Cualquier trabajo de Debian que imprima su dirección local (`@@listo …` o «Local: http://localhost:5173») queda registrado solo.
  useEffect(() => {
    const sub = addAgentListener((e) => {
      if (!e.id.startsWith(JOB_PREFIX)) return;
      if (e.line === undefined) return useLocalServers.getState().unregister(e.id);
      // «Fotos pro» se registra por su cuenta (con su nombre y abriendo la vista sola).
      if (e.id.startsWith(`${JOB_PREFIX}fotos-pro:`) || e.id.startsWith(`${JOB_PREFIX}servidores:`)) return;
      const found = localUrlFromLine(e.line);
      if (found) useLocalServers.getState().register(e.id, e.id.startsWith(`${JOB_PREFIX}preview:`) ? 'Vista previa del proyecto' : 'Servidor local', found);
    });
    return () => sub.remove();
  }, []);

  const ready = servers.filter((x) => x.state === 'ready');
  const waiting = servers.filter((x) => x.state === 'starting');
  const hide = () => useLocalServers.getState().hide();
  const go = (value: string) => {
    const next = previewUrl(value);
    if (next) setUrl(next);
  };

  return (
    <>
      {!current && (ready.length > 0 || waiting.length > 0) ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', right: 12, bottom: insets.bottom + 92, gap: 8, alignItems: 'flex-end' }}>
          {ready.map((x) => (
            <Pressable key={x.id} onPress={() => useLocalServers.getState().show(x.id)} accessibilityRole="button" accessibilityLabel={`Abrir la vista de ${x.title}`}>
              <Glass style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 }}>
                <T size={14}>🌐</T>
                <T size={13} weight="semibold">{`Ver ${shortTitle(x.title)}`}</T>
              </Glass>
            </Pressable>
          ))}
          {waiting.map((x) => (
            <Glass key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
              <ActivityIndicator size="small" color={pal.text} />
              <T size={12} tone="muted">{`Levantando ${shortTitle(x.title)}…`}</T>
            </Glass>
          ))}
        </View>
      ) : null}
      <Modal visible={!!current} animationType="slide" onRequestClose={hide} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: pal.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 }}>
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => go(input)}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Puerto o dirección (5173, localhost:3000)"
              placeholderTextColor={pal.muted}
              accessibilityLabel="Dirección de la vista previa"
              style={{ flex: 1, borderRadius: 14, backgroundColor: pal.surface, color: pal.text, fontFamily: fonts.ui, fontSize: 14, paddingHorizontal: 12, paddingVertical: 8 }}
            />
            <Btn label="Ir" strong onPress={() => go(input)} />
            <Btn label="↻" onPress={() => web.current?.reload()} />
            <Btn label="Cerrar" onPress={hide} />
          </View>
          {ready.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 8, paddingBottom: 6 }}>
              {ready.map((x) => <Btn key={x.id} label={shortTitle(x.title, 18)} strong={x.id === current?.id} onPress={() => useLocalServers.getState().show(x.id)} />)}
            </View>
          ) : null}
          {current ? <T size={11} tone="muted" style={{ paddingHorizontal: 12, paddingBottom: 4 }}>{`${current.title} · sigue encendido al cerrar esta vista`}</T> : null}
          {url ? <WebView ref={web} source={{ uri: url }} style={{ flex: 1 }} originWhitelist={['http://127.0.0.1:*', 'http://localhost:*', 'http://127.0.0.1', 'http://localhost']} javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} allowFileAccess /> : null}
        </View>
      </Modal>
    </>
  );
}
