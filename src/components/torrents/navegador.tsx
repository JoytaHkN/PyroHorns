/** Buscar torrents en una página abierta en la app (con tu sesión: campus, aulas virtuales…). */
import { Directory, File } from 'expo-file-system';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { TextField } from '@/components/finanzas/ui';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { toAddress } from '@/components/transmitir/navegador';
import { errorSummary } from '@/lib/log';
import { fetchScript, grabScript, parsePageMessage, type Source } from '@/lib/torrents';
import { useTorrents } from '@/store/torrents';
import { usePalette } from '@/theme/use-palette';

interface Found {
  magnets: Source[];
  /** Archivos .torrent ya traídos con tu sesión (en base64), por su nombre. */
  files: { name: string; b64: string }[];
  missing: number;
}

export function NavegadorTorrents() {
  const pal = usePalette();
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const [text, setText] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const pending = useRef<Source[]>([]);
  const magnets = useRef<Source[]>([]);

  const grab = (withLinks: boolean) => {
    setFound(null);
    setNote(withLinks ? 'Leyendo la página y sus enlaces…' : 'Leyendo la página…');
    web.current?.injectJavaScript(grabScript(withLinks));
  };

  const onMessage = (e: WebViewMessageEvent) => {
    const m = parsePageMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === 'grab') {
      magnets.current = m.magnets;
      pending.current = m.torrents;
      if (!m.torrents.length) {
        setFound({ magnets: m.magnets, files: [], missing: 0 });
        setNote(m.magnets.length ? `Encontré ${m.magnets.length} magnet.` : 'No encontré torrents ni magnets en esta página. Prueba «con sus enlaces» o entra a la página del curso.');
        return;
      }
      setNote(`Trayendo ${m.torrents.length} archivo(s) .torrent con tu sesión…`);
      web.current?.injectJavaScript(fetchScript(m.torrents.map((t) => t.uri)));
      return;
    }
    const names = new Map(pending.current.map((t) => [t.uri, t.name]));
    const files = m.files.map((f) => ({ name: names.get(f.url) ?? 'archivo', b64: f.b64 }));
    setFound({ magnets: magnets.current, files, missing: pending.current.length - files.length });
    setNote(`Encontré ${files.length} .torrent y ${magnets.current.length} magnet.`);
  };

  const addAll = async () => {
    if (!found) return;
    const workspace = linuxState('debian').workspace;
    if (found.files.length && !workspace) return Alert.alert('Torrents', 'Primero hay que instalar el Linux (Explorar → Terminal).');
    const sources: Source[] = [...found.magnets];
    try {
      if (found.files.length) {
        const dir = new Directory(`file://${workspace}/descargas/torrents`);
        dir.create({ idempotent: true, intermediates: true });
        const stamp = Date.now();
        // Los .torrent quedan escritos antes de pasarlos a la lista (antes se agregaban mientras se escribían).
        const written = await Promise.all(
          found.files.map(async (f, n) => {
            const safe = `${stamp}-${n}-${f.name.replace(/[^\w.\-]+/g, '_')}.torrent`;
            await new File(dir, safe).write(f.b64, { encoding: 'base64' });
            return { uri: `/workspace/descargas/torrents/${safe}`, name: f.name };
          }),
        );
        sources.push(...written);
      }
    } catch (e) {
      return Alert.alert('Torrents', `No pude guardar los .torrent: ${errorSummary(e)}`);
    }
    Alert.alert('Torrents', `Agregué ${useTorrents.getState().add(sources)} a la lista.`);
    setFound(null);
  };

  return (
    <View style={{ gap: 8 }}>
      <TextField value={text} onChange={setText} placeholder="https://campus.tu-instituto.cl" />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pill small primary label="Abrir" onPress={() => (setFound(null), setNote(''), setUrl(toAddress(text)))} />
        {url ? <Pill small label="Cerrar" onPress={() => (setUrl(null), setFound(null), setNote(''))} /> : null}
      </View>
      {url ? (
        <>
          <View style={{ height: 360, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: pal.line }}>
            <WebView
              ref={web}
              source={{ uri: url }}
              originWhitelist={['https://*']}
              onMessage={onMessage}
              onNavigationStateChange={(s: { url?: string }) => s.url && setText(s.url)}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              setSupportMultipleWindows={false}
              mixedContentMode="never"
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Chip label="Buscar en esta página" onPress={() => grab(false)} />
            <Chip label="…y sus enlaces" soft onPress={() => grab(true)} />
          </View>
        </>
      ) : (
        <T size={12} tone="muted">Abre la página, inicia sesión si te la pide, entra al curso o a la carpeta y toca «Buscar». Usa tu sesión, así funciona donde la búsqueda simple no entra.</T>
      )}
      {note ? <T size={12} tone="muted">{note}</T> : null}
      {found && (found.files.length || found.magnets.length) ? (
        <>
          {[...found.files.map((f) => `${f.name} (.torrent)`), ...found.magnets.map((m) => `${m.name} (magnet)`)].slice(0, 40).map((n) => (
            <T key={n} size={13}>{`• ${n}`}</T>
          ))}
          {found.missing > 0 ? <T size={12} tone="muted">{`${found.missing} archivo(s) no se pudieron traer.`}</T> : null}
          <Chip label={`Agregar los ${found.files.length + found.magnets.length}`} onPress={() => void addAll()} />
        </>
      ) : null}
    </View>
  );
}
