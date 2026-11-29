import '../../global.css';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import {
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  useFonts,
} from '@expo-google-fonts/outfit';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Uniwind } from 'uniwind';
import { RestoreScreen } from '@/components/restore-screen';
import { useBoot } from '@/store/boot';
import { registerDevice } from '@/lib/assistant/device';
import { registerCloud } from '@/lib/cloud';
import { setSpeaker } from '@/lib/engine';
import { diag, setDiagSink, setDiagTextSink } from '@/lib/diag-log';
import { APP_BUILD } from '@/lib/app-build';
import { setWorkService } from '@/lib/background';
import { speakText } from '@/lib/voice/speak';
import { registerNativeLlama } from '@/lib/native';
import { flushWrites } from '@/store/chat';
import { appendDiag, appendDiagText, requestContactsPermission, startWork, stopWork } from '@pyrohorns/llama';
import { useSettings } from '@/store/settings';
import { palette } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Diagnóstico de las versiones de prueba (P36): eventos técnicos y errores de JavaScript, sin contenido (S9).
setDiagSink(appendDiag);
setDiagTextSink(appendDiagText, () => useSettings.getState().diagTexts);
diag('app', 'inicio', { compilacion: APP_BUILD });
type ErrorHandler = (error: unknown, fatal?: boolean) => void;
const errorUtils = (globalThis as { ErrorUtils?: { getGlobalHandler(): ErrorHandler; setGlobalHandler(h: ErrorHandler): void } }).ErrorUtils;
if (errorUtils) {
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, fatal) => {
    const e = error as Error | undefined;
    const stack = (e?.stack ?? '').split('\n').slice(0, 6).join(' | ');
    appendDiag(`app error_js fatal=${!!fatal} ${e?.name ?? 'Error'}: ${String(e?.message ?? '').slice(0, 160)} ${stack.slice(0, 400)}`);
    previous(error, fatal);
  });
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    JetBrainsMono_400Regular,
  });
  const scheme = useSettings((s) => s.scheme);
  const boot = useBoot((s) => s.state);

  useEffect(() => {
    Uniwind.setTheme(scheme);
  }, [scheme]);

  // Abre la base (cifrada en Android) y carga las conversaciones.
  useEffect(() => {
    void useBoot.getState().start();
  }, []);

  // Registra el motor nativo (F1.5); si no está, el chat sigue con MockProvider.
  useEffect(() => {
    void registerNativeLlama();
    if (Platform.OS === 'android') setWorkService({ start: startWork, stop: stopWork });
    registerCloud();
    registerDevice();
    setSpeaker(speakText);
  }, []);

  // Al pasar a segundo plano se escribe lo pendiente del streaming.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      diag('app', 'estado', { valor: s });
      if (s !== 'active') void flushWrites();
    });
    return () => sub.remove();
  }, []);

  const ready = fontsLoaded && boot !== 'loading';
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
      </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
