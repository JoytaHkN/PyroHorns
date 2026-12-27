/**
 * Las webs para practicar (P103, parte A), abiertas tal cual dentro de la app. Se queda dentro de la misma web (los enlaces a otros
 * sitios van al navegador), recuerda la última página para «seguir donde quedaste» y guarda notas propias por web. Nada de la web
 * se copia ni se guarda, salvo su dirección. Si la app pasa un rato en segundo plano o se abre otra pantalla encima, la web se
 * descarga para que sus animaciones no sigan gastando batería; al volver se abre en la misma página.
 */
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { AppState, BackHandler, Linking, Pressable, View } from 'react-native';
import { WebView as NativeWebView } from 'react-native-webview';
import { Field } from '@/components/aprender/ui';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { sameSite, startUrl, webById } from '@/data/aprender/webs';
import { useAprender } from '@/store/aprender';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';

interface WebRef {
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
}
const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown> & { ref?: Ref<WebRef> }>;

/** Las webs de una sola página cambian de dirección sin recargar: se avisa de cada cambio para recordar dónde quedaste. */
const TRACK_JS = `(function () {
  if (window.__phTrack) return; window.__phTrack = true;
  function send() { try { window.ReactNativeWebView.postMessage(JSON.stringify({ u: location.href, t: document.title })); } catch (e) {} }
  var ps = history.pushState, rs = history.replaceState;
  history.pushState = function () { var r = ps.apply(this, arguments); setTimeout(send, 60); return r; };
  history.replaceState = function () { var r = rs.apply(this, arguments); setTimeout(send, 60); return r; };
  window.addEventListener('popstate', function () { setTimeout(send, 60); });
  window.addEventListener('hashchange', send);
  send(); setTimeout(send, 1500);
})(); true;`;

/** Tiempo fuera de la vista antes de descargar la web. */
const SLEEP_MS = 20_000;

export default function AprenderWeb() {
  const pal = usePalette();
  // `u`: una página de esa misma web que se quiere abrir directo (p. ej. el nivel de Bandit); si no es de ella, se ignora.
  const { w, u } = useLocalSearchParams<{ w?: string; u?: string }>();
  const web = webById(w ?? '');
  const [visit] = useState(() => (web ? useAprender.getState().webs[web.id] : undefined));
  const [start] = useState(() => (web ? startUrl(web.url, u, visit?.lastUrl) : ''));
  const [source, setSource] = useState(start);
  const [current, setCurrent] = useState({ url: start, title: visit?.lastTitle ?? '' });
  const [nav, setNav] = useState({ back: false, forward: false });
  const [alive, setAlive] = useState(true);
  /** Sube para volver a montar la web (al despertar o al ir al inicio). */
  const [gen, setGen] = useState(0);
  const [failed, setFailed] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState(visit?.notes ?? '');
  const ref = useRef<WebRef>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUrl = useRef(start);
  const currentTitle = useRef(visit?.lastTitle ?? '');
  const mounted = useRef(true);
  // Declarado antes que useFocusEffect: al cerrar la pantalla se marca primero, y la limpieza del foco ya no deja un temporizador vivo.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Solo cuando la página cambia de verdad: la web avisa varias veces por navegación (al cargar, al terminar, por el script).
  const remember = useCallback(
    (url: string, title?: string) => {
      if (!web || !sameSite(web.url, url)) return;
      const t = title?.trim() ?? '';
      const keep = t || (url === currentUrl.current ? currentTitle.current : '');
      if (url === currentUrl.current && keep === currentTitle.current) return;
      currentUrl.current = url;
      currentTitle.current = keep;
      setCurrent({ url, title: keep });
      useAprender.getState().visit(web.id, url, keep || undefined);
    },
    [web],
  );

  // Fuera de la vista (otra app u otra pantalla encima) por más de 20 s: se descarga la web.
  const visible = useRef({ app: AppState.currentState === 'active', screen: true });
  const aliveRef = useRef(true);
  const wake = useCallback((url?: string) => {
    if (url !== undefined || !aliveRef.current) {
      setSource(url ?? currentUrl.current);
      setGen((g) => g + 1);
    }
    aliveRef.current = true;
    setAlive(true);
    setFailed(false);
  }, []);
  const update = useCallback(() => {
    if (!mounted.current) return;
    const shown = visible.current.app && visible.current.screen;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (shown) wake();
    else
      timer.current = setTimeout(() => {
        aliveRef.current = false;
        setAlive(false);
      }, SLEEP_MS);
  }, [wake]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      visible.current.app = s === 'active';
      update();
    });
    return () => sub.remove();
  }, [update]);
  useFocusEffect(
    useCallback(() => {
      visible.current.screen = true;
      update();
      return () => {
        visible.current.screen = false;
        update();
      };
    }, [update]),
  );

  // Atrás del teléfono: primero dentro de la web.
  useFocusEffect(
    useCallback(() => {
      if (!nav.back || !alive) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        ref.current?.goBack();
        return true;
      });
      return () => sub.remove();
    }, [nav.back, alive]),
  );
  const uri = useMemo(() => ({ uri: source }), [source]);
  const onNav = useCallback(
    (e: { url: string; title?: string; canGoBack: boolean; canGoForward: boolean; loading?: boolean }) => {
      setNav((n) => (n.back === e.canGoBack && n.forward === e.canGoForward ? n : { back: e.canGoBack, forward: e.canGoForward }));
      if (!e.loading) remember(e.url, e.title);
    },
    [remember],
  );
  const onMessage = useCallback(
    (e: { nativeEvent: { data: string } }) => {
      try {
        const m = JSON.parse(e.nativeEvent.data) as { u?: unknown; t?: unknown };
        if (typeof m.u === 'string') remember(m.u, typeof m.t === 'string' ? m.t : undefined);
      } catch {
        // Mensajes de la propia web: se ignoran.
      }
    },
    [remember],
  );
  const webUrl = web?.url ?? '';
  const allow = useCallback(
    (r: { url: string; isTopFrame?: boolean }) => {
      if (r.isTopFrame === false || /^(about|data|blob):/i.test(r.url)) return true;
      if (/^https?:/i.test(r.url) && sameSite(webUrl, r.url)) return true;
      void Linking.openURL(r.url).catch(() => undefined);
      return false;
    },
    [webUrl],
  );
  const onError = useCallback(() => setFailed(true), []);

  if (!web) {
    return (
      <Screen>
        <BackHeader title="Web" />
        <View style={{ padding: 16, gap: 12 }}>
          <T tone="muted">No se encontró esa web.</T>
          <Pill small label="Volver a Aprender" onPress={() => router.replace('/aprender')} />
        </View>
      </Screen>
    );
  }

  const saveNotes = () => useAprender.getState().setNotes(web.id, notes);
  const ask = () => {
    useIncoming.getState().setDraft(
      `Estoy practicando en «${web.name}»${current.title ? `, en la página «${current.title}»` : ''} (${current.url}). ` +
        'Explícame en español y con ejemplos simples el tema de esa página, y hazme dos preguntas para comprobar que lo entendí.',
    );
    router.navigate('/chat');
  };
  const tool = (label: string, onPress: () => void, disabled = false, a11y?: string) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={a11y ?? label} hitSlop={6} style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 6, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}>
      <T size={15} weight="semibold">{label}</T>
    </Pressable>
  );

  return (
    <Screen keyboard>
      <BackHeader title={web.name} subtitle={`${web.author}${web.access === 'parcial' ? ' · una parte es de pago' : ''}`} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 2 }}>
        {tool('‹', () => ref.current?.goBack(), !nav.back || !alive, 'Atrás')}
        {tool('›', () => ref.current?.goForward(), !nav.forward || !alive, 'Adelante')}
        {tool('↻', () => (alive && !failed ? ref.current?.reload() : wake(currentUrl.current)), false, 'Recargar')}
        {tool('⌂', () => wake(web.url), false, 'Inicio de la web')}
        <View style={{ flex: 1 }} />
        {tool('📝', () => { if (notesOpen) saveNotes(); setNotesOpen(!notesOpen); }, false, 'Notas')}
        {tool('💬', ask, false, 'Preguntar a PyroHorns')}
        {tool('↗', () => void Linking.openURL(current.url).catch(() => undefined), false, 'Abrir en el navegador')}
      </View>
      {notesOpen ? (
        <Glass style={{ marginHorizontal: 12, marginBottom: 8, borderRadius: 16, padding: 10, gap: 8 }}>
          <Field label={`Tus notas de ${web.name} (se guardan solo en el teléfono)`} value={notes} onChangeText={setNotes} onBlur={saveNotes} multiline placeholder="Lo que quieras recordar o preguntar después…" style={{ minHeight: 90 }} />
          <Pill small label="Guardar y cerrar" onPress={() => { saveNotes(); setNotesOpen(false); }} />
        </Glass>
      ) : null}
      <View style={{ flex: 1, borderTopWidth: 1, borderTopColor: pal.line }}>
        {failed ? (
          <View style={{ padding: 20, gap: 12 }}>
            <T weight="semibold">No se pudo abrir la página.</T>
            <T size={13} tone="muted">Revisa la conexión a internet. Las lecciones propias funcionan sin internet.</T>
            <Pill small icon="refresh" label="Reintentar" onPress={() => wake(currentUrl.current)} />
          </View>
        ) : alive ? (
          <WebView
            key={`${source}#${gen}`}
            ref={ref}
            source={uri}
            originWhitelist={['https://*', 'about:*', 'data:*', 'blob:*']}
            onShouldStartLoadWithRequest={allow}
            onNavigationStateChange={onNav}
            onMessage={onMessage}
            onError={onError}
            injectedJavaScript={TRACK_JS}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            textZoom={100}
            style={{ flex: 1, backgroundColor: pal.bg }}
          />
        ) : (
          <View style={{ padding: 20, gap: 12 }}>
            <T size={13} tone="muted">La web se pausó para ahorrar batería.</T>
            <Pill small label="Seguir donde quedaste" onPress={() => wake(currentUrl.current)} />
          </View>
        )}
      </View>
    </Screen>
  );
}
