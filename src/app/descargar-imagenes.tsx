import AsyncStorage from '@react-native-async-storage/async-storage';
import { hasAllFilesAccess, saveImageToGallery } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File, Paths } from 'expo-file-system';
import { useRef, useState, type ComponentType } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { ImageViewer } from '@/components/image-viewer';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { browserNavAllowed, CAPTURE_JS, cookieAllowed, extensionFor, extractImageUrls, fileNameFor, GALLERY_OUT, galleryRunScript, MAX_IMAGE_BYTES, normalizePageUrl, parseCapture, rememberSaved, savedSummary } from '@/lib/imagenes-web';
import { runJob } from '@/lib/linux-job';
import { useSettings } from '@/store/settings';
import { errorSummary } from '@/lib/log';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown>>;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
/** Nombres de las imágenes ya guardadas en la galería (para contar «nuevas» y «ya estaban»). */
const KNOWN_KEY = 'pyrohorns-imagenes-guardadas';
const loadKnown = async (): Promise<string[]> => {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KNOWN_KEY)) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/** Descarga masiva: baja todas las imágenes que una página trae en su HTML y las guarda en la galería. */
export default function DescargarImagenes() {
  const pal = usePalette();
  const [input, setInput] = useState('');
  const [page, setPage] = useState<string | null>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState('');
  const [view, setView] = useState<string | null>(null);
  const cancel = useRef(false);
  /** Detiene gallery-dl (lo da `runJob`). */
  const stopGallery = useRef<(() => void) | null>(null);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const [browser, setBrowser] = useState<string | null>(null);
  const [cookie, setCookie] = useState('');
  const [note, setNote] = useState('');
  const box = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  const search = async () => {
    const target = normalizePageUrl(input);
    if (!target) return Alert.alert('Dirección no válida', 'Escribe una dirección web, por ejemplo ejemplo.com/galeria.');
    setBusy('Buscando imágenes…');
    setUrls([]);
    try {
      const res = await fetch(target, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' } });
      if (!res.ok) {
        if (res.status === 404) throw new Error('La página no existe (404). Revisa la dirección.');
        throw new Error(`La página no respondió bien (${res.status}).`);
      }
      const type = res.headers.get('content-type') ?? '';
      const found = /^image\//i.test(type) ? [target] : extractImageUrls(await res.text(), res.url || target);
      setPage(target);
      setCookie('');
      setUrls(found);
      setPicked(new Set(found));
      if (!found.length) Alert.alert('Sin imágenes', 'La página no trae imágenes que se puedan leer. Si las carga al desplazarte, esta forma no las ve.');
    } catch (e) {
      const msg = errorSummary(e);
      const friendly = /Invalid URL|MalformedURLException|Illegal character|unsupported URL|no es una URL/i.test(msg)
        ? 'La dirección no es válida. Revisa que esté bien escrita.'
        : /Unable to resolve host|UnknownHost|ENOTFOUND|no address associated|Failed to connect|timed out|Network request failed/i.test(msg)
          ? 'No se pudo conectar. Revisa la dirección y tu conexión.'
          : msg;
      Alert.alert('No se pudo abrir la página', friendly);
    } finally {
      setBusy(null);
    }
  };

  const download = async () => {
    if (!page) return;
    const chosen = urls.filter((u) => picked.has(u));
    if (!chosen.length) return Alert.alert('Nada elegido', 'Marca al menos una imagen.');
    const host = new URL(page).hostname;
    const dir = new Directory(Paths.cache, 'descarga-web');
    if (!dir.exists) dir.create({ intermediates: true });
    const end = keepWorking('Descargando imágenes', '/descargar-imagenes');
    cancel.current = false;
    const known = new Set(await loadKnown());
    const savedNames: string[] = [];
    let added = 0;
    let existing = 0;
    let failed = 0;
    let next = 0;
    const worker = async () => {
      while (!cancel.current) {
        const i = next++;
        if (i >= chosen.length) return;
        const url = chosen[i]!;
        try {
          // La cookie de la página solo va a imágenes del mismo sitio, nunca a terceros.
          const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: page, Accept: 'image/*,*/*', ...(cookie && cookieAllowed(url, page) ? { Cookie: cookie } : {}) } });
          if (!res.ok) throw new Error(String(res.status));
          const type = res.headers.get('content-type') ?? '';
          if (type && !/^image\//i.test(type)) throw new Error('no es imagen');
          const buf = await res.arrayBuffer();
          if (buf.byteLength > MAX_IMAGE_BYTES || buf.byteLength < 200) throw new Error('tamaño');
          const name = fileNameFor(url, extensionFor(type, url), host);
          const file = new File(dir, name);
          if (file.exists) file.delete();
          file.create();
          await file.write(new Uint8Array(buf));
          await saveImageToGallery(file.uri.replace(/^file:\/\//, ''));
          file.delete();
          // Mismo nombre = misma dirección: si ya se había guardado, la galería devuelve la que tenía.
          if (known.has(name)) existing++;
          else added++;
          savedNames.push(name);
        } catch {
          failed++;
        }
        setProgress(savedSummary({ done: added + existing + failed, total: chosen.length, added, existing, failed }));
      }
    };
    setBusy('Descargando…');
    try {
      await Promise.all([worker(), worker(), worker(), worker()]);
    } finally {
      setBusy(null);
      end({ text: `${added} imágenes nuevas guardadas` });
      if (savedNames.length) await AsyncStorage.setItem(KNOWN_KEY, JSON.stringify(rememberSaved([...known], savedNames))).catch(() => {});
    }
    Alert.alert(cancel.current ? 'Detenido' : 'Listo', `${added} nuevas en la galería${existing ? `, ${existing} que ya habías bajado antes (no se duplican)` : ''}${failed ? ` y ${failed} que no se pudieron bajar (la página las protege o ya no existen)` : ''}.`);
  };


  const gallery = async () => {
    const target = normalizePageUrl(input);
    if (!target) return Alert.alert('Dirección no válida', 'Escribe algo como ejemplo.com/galeria.');
    if (!linuxState('debian').installed) return Alert.alert('Falta Linux', 'Instálalo en Explorar → Instalar todo (o en la Terminal) y vuelve.');
    const share = useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
    const out = share ? GALLERY_OUT : '$HOME/descargas-web';
    const end = keepWorking('Descargando con gallery-dl', '/descargar-imagenes');
    setBusy('gallery-dl trabajando… (la primera vez se instala)');
    setGalleryBusy(true);
    setNote('');
    let last = '';
    try {
      const { code, output } = await runJob(galleryRunScript(target, out), share, 'Descargando imágenes…', (l) => { last = l.trim().slice(-90); setProgress(last); }, (stop) => { stopGallery.current = stop; });
      if (code === 130) {
        setNote(`Detenido. Lo que alcanzó a bajar quedó en ${share ? GALLERY_OUT : '$HOME/descargas-web (Linux de la app)'}.`);
        end({ skip: true });
        return;
      }
      if (code !== 0) throw new Error(output.split('\n').filter(Boolean).slice(-3).join(' ') || `Código ${code}`);
      setNote(share ? `Listo. Carpeta: ${GALLERY_OUT}` : 'Listo, pero dentro del Linux de la app ($HOME/descargas-web): para tenerlas en la galería activa «Todo el almacenamiento» en Ajustes.');
      end({ text: 'Descarga terminada' });
    } catch (e) {
      setNote(`No se pudo: ${errorSummary(e)}. Si el sitio no está entre los que gallery-dl conoce, usa el navegador.`);
      end({ failed: true, text: 'La descarga falló' });
    } finally {
      stopGallery.current = null;
      setGalleryBusy(false);
      setBusy(null);
    }
  };

  const onMessage = (data: string) => {
    const m = parseCapture(data);
    if (!m) return;
    if (m.type === 'progress') setProgress(m.text);
    else if (m.type === 'error') { setBusy(null); Alert.alert('No se pudo capturar', m.text); }
    else {
      setBusy(null);
      setPage(m.page);
      setCookie(m.cookie);
      setUrls(m.urls);
      setPicked(new Set(m.urls));
      setBrowser(null);
      setProgress('');
      if (!m.urls.length) Alert.alert('Sin imágenes', 'No se encontró ninguna en la página abierta.');
    }
  };

  const toggle = (u: string) => setPicked((p) => { const n = new Set(p); if (n.has(u)) n.delete(u); else n.add(u); return n; });

  if (browser) {
    return (
      <Screen>
        <BackHeader title="Navegador" subtitle="Entra a tu cuenta si hace falta; luego captura" />
        {browser.startsWith('http:') ? <T size={12} tone="error" style={{ paddingHorizontal: 12, paddingBottom: 6 }}>Página sin cifrar (http): lo que escribas aquí, como tu contraseña, viaja a la vista. Si el sitio tiene https, úsalo.</T> : null}
        <View style={{ flex: 1 }}>
          <WebView ref={web} source={{ uri: browser }} originWhitelist={browser.startsWith('http:') ? ['https://*', 'http://*'] : ['https://*']} onShouldStartLoadWithRequest={(r: { url: string }) => browserNavAllowed(r.url, browser)} style={{ flex: 1 }} javaScriptEnabled domStorageEnabled thirdPartyCookiesEnabled sharedCookiesEnabled setSupportMultipleWindows={false} userAgent={UA} onMessage={(e: { nativeEvent: { data: string } }) => onMessage(e.nativeEvent.data)} />
        </View>
        <View style={{ padding: 10, gap: 6 }}>
          {progress && busy ? <T size={12} tone="muted">{progress}</T> : null}
          <Pill label={busy ? 'Recorriendo la página…' : 'Capturar imágenes de esta página'} onPress={() => { if (!busy) { setBusy('capturando'); web.current?.injectJavaScript(CAPTURE_JS); } }} />
          <Pill small label="Cerrar sin capturar" onPress={() => { setBrowser(null); setBusy(null); setProgress(''); }} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen keyboard>
      <BackHeader title="Descargar imágenes" subtitle="Todas las de una página, de una vez" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={12} tone="muted">
            Pega la dirección de una página: la app busca las imágenes que trae (fotos, miniaturas a su mayor tamaño, fondos y enlaces a imágenes), las ves y bajas las que marques a la galería.
            «Rápido» lee el HTML. Si la página carga con JavaScript o pide sesión, usa el navegador: la recorre hasta el final y captura lo que tú ves (las cookies que comparte son las que la página deja leer). «gallery-dl» conoce unos 300 sitios (solo contenido público). No salta protecciones ni DRM. Respeta los derechos de autor de lo que bajes.
          </T>
        </Glass>
        <TextInput value={input} onChangeText={setInput} placeholder="ejemplo.com/galeria" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={box} accessibilityLabel="Dirección de la página" onSubmitEditing={() => void search()} />
        <Pill label={busy && !urls.length ? busy : 'Buscar imágenes (rápido)'} onPress={() => { if (!busy) void search(); }} />
        <Pill small label="Abrir en navegador y capturar (JavaScript, con tu sesión)" onPress={() => { const t = normalizePageUrl(input); if (!t) Alert.alert('Dirección no válida', 'Escribe algo como ejemplo.com/galeria.'); else setBrowser(t); }} />
        <Pill small label="Sitios de galerías con gallery-dl (Linux de la app)" onPress={() => { if (!busy) void gallery(); }} />
        {note ? <T size={12} tone="muted">{note}</T> : null}
        {busy && !urls.length ? <T size={12} tone="muted">{progress}</T> : null}
        {galleryBusy ? <Pill small label="Detener gallery-dl" onPress={() => stopGallery.current?.()} /> : null}

        {urls.length ? (
          <>
            <T size={13} weight="semibold">{`${picked.size} de ${urls.length} marcadas`}</T>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pressable onPress={() => setPicked(new Set(urls))} accessibilityRole="button"><T size={12} tone="muted">Marcar todas</T></Pressable>
              <Pressable onPress={() => setPicked(new Set())} accessibilityRole="button"><T size={12} tone="muted">Quitar todas</T></Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {urls.map((u) => (
                <View key={u} style={{ width: 96, height: 96 }}>
                  <Pressable onPress={() => setView(u)} accessibilityRole="imagebutton" accessibilityLabel="Ver imagen">
                    <Image source={{ uri: u, headers: { Referer: page ?? '' } }} style={{ width: 96, height: 96, borderRadius: 10, backgroundColor: pal.surface, opacity: picked.has(u) ? 1 : 0.35 }} />
                  </Pressable>
                  <Pressable onPress={() => toggle(u)} hitSlop={6} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(u) }} style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: picked.has(u) ? pal.ink : 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                    <T size={13} weight="bold">{picked.has(u) ? '✓' : ''}</T>
                  </Pressable>
                </View>
              ))}
            </View>
            <Pill label={busy ? busy : `Descargar ${picked.size}`} onPress={() => { if (!busy) void download(); }} />
            {busy ? <Pill small label="Detener" onPress={() => { cancel.current = true; }} /> : null}
            {progress ? <T size={12} tone="muted">{progress}</T> : null}
          </>
        ) : null}
      </ScrollView>
      {view ? <ImageViewer url={view} alt="Imagen de la página" onClose={() => setView(null)} /> : null}
    </Screen>
  );
}
