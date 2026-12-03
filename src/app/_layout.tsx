import '../../global.css';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import {
  Sora_400Regular,
  Sora_500Medium,
  Sora_600SemiBold,
  Sora_700Bold,
  useFonts,
} from '@expo-google-fonts/sora';
import { Stack, router, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { HeroUINativeProvider } from 'heroui-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkIncoming } from '@/lib/incoming';
import { setOwnAgendaOpener } from '@/lib/events';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Uniwind } from 'uniwind';
import { Intro } from '@/components/intro';
import { RestoreScreen } from '@/components/restore-screen';
import { APP_BUILD } from '@/lib/app-build';
import { useBoot } from '@/store/boot';
import { registerPhone, setupDiagnostics } from '@/lib/startup';
import { requestContactsPermission, screenFrames, setLightBars } from '@pyrohorns/llama';
import { diag } from '@/lib/diag-log';
import { useSettings } from '@/store/settings';
import { palette } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

setupDiagnostics();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Sora_400Regular,
    Sora_500Medium,
    Sora_600SemiBold,
    Sora_700Bold,
    JetBrainsMono_400Regular,
  });
  const scheme = useSettings((s) => s.scheme);
  const boot = useBoot((s) => s.state);

  useEffect(() => {
    Uniwind.setTheme(scheme);
  }, [scheme]);

  // Barras del sistema legibles en los dos temas; se repite al volver de otra app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const apply = () => setLightBars(scheme === 'light');
    const timer = setTimeout(apply, 300);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && apply());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [scheme]);

  // Abre la base (cifrada en Android) y carga las conversaciones.
  useEffect(() => {
    void useBoot.getState().start();
  }, []);

  useEffect(registerPhone, []);
  useEffect(() => {
    setOwnAgendaOpener(() => router.push('/events'));
    return () => setOwnAgendaOpener(null);
  }, []);

  // P28-F5: lo que otras apps envían (Compartir → PyroHorns, «crear nota») abre una nota nueva, sin guardarla sola (S11).
  useEffect(() => {
    if (Platform.OS !== 'android' || boot !== 'ready') return;
    checkIncoming();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && checkIncoming());
    return () => sub.remove();
  }, [boot]);

  // P48: fluidez de cada pantalla al dejarla (los tirones al entrar en Ajustes no se veían en la media de toda la app).
  const pathname = usePathname();
  const shown = useRef({ path: '', at: 0 });
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const prev = shown.current;
    const x = JSON.parse(screenFrames()) as { frames: number; slow: number; p90: number; worst: number };
    if (prev.path && x.frames) {
      diag('pantalla', 'fluidez', { pantalla: prev.path, s: (Date.now() - prev.at) / 1000, imagenes: x.frames, lentas: x.slow, p90: x.p90, peor: x.worst });
    }
    shown.current = { path: pathname, at: Date.now() };
  }, [pathname]);

  const ready = fontsLoaded && boot !== 'loading';
  // P83: intro la primera vez y tras cada actualización (la compilación cambia). En el visor web no sale.
  // Se decide con los ajustes ya leídos del almacenamiento (si no, saldría siempre).
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const check = () => setIntro(useSettings.getState().introBuild !== APP_BUILD);
    if (useSettings.persist.hasHydrated()) check();
    else return useSettings.persist.onFinishHydration(check);
  }, [ready]);
  const endIntro = useCallback(() => {
    setIntro(false);
    useSettings.getState().setIntroBuild(APP_BUILD);
  }, []);
  // Contactos desde la primera vez, para reconocer nombres al llamar (P37-6). Si se niega, se vuelve a pedir al llamar.
  useEffect(() => {
    if (!ready || Platform.OS !== 'android' || useSettings.getState().contactsAsked) return;
    useSettings.getState().setContactsAsked();
    void requestContactsPermission().catch(() => {});
  }, [ready]);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette[scheme].page }}>
      <KeyboardProvider>
      <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
        {boot === 'ready' ? (
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'fade',
              contentStyle: { backgroundColor: palette[scheme].bg },
            }}
          />
        ) : (
          <RestoreScreen />
        )}
        {intro && boot === 'ready' ? <Intro onDone={endIntro} /> : null}
      </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
