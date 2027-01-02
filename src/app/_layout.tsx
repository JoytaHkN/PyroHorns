import { esDeNoche, msHastaCambio } from '@/lib/tema-horario';
import { esHuawei } from '@/lib/fabricante';
import { useChat } from '@/store/chat';
import { takeAutomation } from '@pyrohorns/llama/src/automations';
import { runAutomation } from '@/lib/engine';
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
import { useEffect, useRef } from 'react';
import { takeNotices } from '@/lib/bank-sync';
const loadFinance = () => import('@/lib/finanzas-avisos');
const loadBackup = () => import('@/lib/respaldo-auto');
import { installVoiceAccessFlow, voiceAccessOffered, voiceAccessStatus } from '@/lib/voice-access';
import { voiceAccessPrompt } from '@/lib/voice-access-prompt';
import { watchNotesWidget } from '@/lib/notas-widget-sync';
import { openNoticeRoute } from '@/lib/open-notice';
import { watchResumes } from '@/lib/quota-resume';
import { setupDesktop } from '@/lib/desktop-setup';
import { checkIncoming } from '@/lib/incoming';
import { introPassed } from '@/lib/incoming-parse';
import { useIncoming } from '@/store/incoming';
import { setOwnAgendaOpener } from '@/lib/events';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Uniwind } from 'uniwind';
import { AppLockGate } from '@/components/app-lock';
import { useAppGate } from '@/store/app-lock';
import { RestoreScreen } from '@/components/restore-screen';
import { LocalPreviewHost } from '@/components/local-preview';
import { TransferBanner } from '@/components/transfer-banner';
import { useBoot } from '@/store/boot';
import { registerPhone, setupDiagnostics } from '@/lib/startup';
import { openBackgroundSettings, requestContactsPermission, takeRoute, screenFrames, watchFrames, setLightBars, setOrbColors } from '@pyrohorns/llama';
import { diag } from '@/lib/diag-log';
import { useSettings } from '@/store/settings';
import { palette } from '@/theme/tokens';
import { useTheme } from '@/theme/use-palette';
import { applyThemeVariables } from '@/theme/apply';
import { Alert, DialogHost } from '@/components/dialog';

SplashScreen.preventAutoHideAsync().catch(() => {});

setupDiagnostics();
setupDesktop();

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
  // P116: con el tema automático, oscuro de noche y claro de día; se vuelve a mirar justo al anochecer y al amanecer y al volver a la app.
  const schemeAuto = useSettings((s) => s.schemeAuto);
  useEffect(() => {
    if (!schemeAuto) return;
    let t: ReturnType<typeof setTimeout>;
    const aplicar = () => {
      const now = new Date();
      useSettings.getState().setScheme(esDeNoche(now) ? 'dark' : 'light');
      clearTimeout(t);
      t = setTimeout(aplicar, msHastaCambio(now) + 1000);
    };
    aplicar();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && aplicar());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [schemeAuto]);
  // El color elegido llega también a los componentes de HeroUI (interruptores, avisos) y al orbe.
  const theme = useTheme();
  useEffect(() => {
    applyThemeVariables(theme);
    setOrbColors(theme.orb);
  }, [theme]);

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
    void checkIncoming();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void checkIncoming());
    return () => sub.remove();
  }, [boot]);

  // Taller: si autorizaste seguir al volver el cupo, se hace al llegar la hora (alarma, o al abrir la app).
  useEffect(() => {
    if (Platform.OS !== 'android' || boot !== 'ready') return;
    return watchResumes();
  }, [boot]);

  // Tocar el aviso «Preparando la respuesta» o «Claude Code trabajando» abre esa conversación.
  useEffect(() => {
    if (Platform.OS !== 'android' || boot !== 'ready') return;
    const go = () => openNoticeRoute(takeRoute());
    const timer = setTimeout(go, 300);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setTimeout(go, 300));
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [boot]);

  // El widget de notas de la pantalla de inicio sigue a las notas.
  useEffect(() => {
    if (Platform.OS !== 'android' || boot !== 'ready') return;
    return watchNotesWidget();
  }, [boot]);

  // Finanzas y respaldo: carga diferida para no bloquear el arranque.
  useEffect(() => {
    if (Platform.OS !== 'android' || boot !== 'ready') return;
    takeNotices();
    void loadFinance().then((m) => m.refreshFinanceSurfaces());
    void loadBackup().then((m) => m.runAutoBackup());
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        takeNotices();
        void loadFinance().then((m) => m.refreshFinanceSurfaces());
      }
    });
    return () => sub.remove();
  }, [boot]);

  // P48: fluidez de cada pantalla al dejarla (los tirones al entrar en Ajustes no se veían en la media de toda la app).
  const pathname = usePathname();
  const shown = useRef({ path: '', at: 0 });
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // Empieza a medir en esta ventana (no hace nada si ya mide): sin esto el informe se quedaba sin datos de fluidez.
    watchFrames();
    const prev = shown.current;
    const x = JSON.parse(screenFrames()) as { frames: number; slow: number; p90: number; worst: number };
    if (prev.path && x.frames) {
      diag('pantalla', 'fluidez', { pantalla: prev.path, s: (Date.now() - prev.at) / 1000, imagenes: x.frames, lentas: x.slow, p90: x.p90, peor: x.worst });
    }
    shown.current = { path: pathname, at: Date.now() };
  }, [pathname]);
  // Si la app arrancó en otra pantalla (un enlace pyrohorns://), no hay intro: lo compartido después se abre en el momento.
  useEffect(() => {
    const { introDone, landing } = useIncoming.getState();
    if (introDone || !introPassed(false, pathname)) return;
    useIncoming.setState({ introDone: true, landing: null });
    if (landing) router.push(landing);
  }, [pathname]);

  const ready = fontsLoaded && boot !== 'loading';
  // Los diálogos de la primera vez (permiso de contactos, ahorro de batería) esperan a que el pase se resuelva: no se pisan con la huella.
  const passed = useAppGate((s) => s.passed);
  // Primer arranque: ya sale el aviso de la batería; el de «PyroHorns Voz» espera al siguiente para no poner dos diálogos seguidos.
  const firstRun = useRef(!useSettings.getState().backgroundAsked);
  // v1 etapa 5: si se abrió desde el aviso de una tarea programada, se ejecuta.
  useEffect(() => {
    if (!ready || boot !== 'ready') return;
    const check = () => {
      const id = takeAutomation();
      if (!id) return;
      router.push('/chat');
      void runAutomation(id).then((conv) => conv && useChat.getState().select(conv));
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setTimeout(check, 300));
    return () => sub.remove();
  }, [ready, boot]);
  // Contactos desde la primera vez, para reconocer nombres al llamar (P37-6). Si se niega, se vuelve a pedir al llamar.
  useEffect(() => {
    if (!ready || !passed || Platform.OS !== 'android' || useSettings.getState().contactsAsked) return;
    useSettings.getState().setContactsAsked();
    void requestContactsPermission().catch(() => {});
  }, [ready, passed]);
  // La pantalla de bienvenida se quita en cuanto hay tipografías: así el pase (la huella) no espera a abrir la base ni a cargar los chats.
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);
  // P70: la primera vez, los dos ajustes del teléfono que evitan que cierre la app en segundo plano (Huawei la cerraba visible).
  useEffect(() => {
    if (!ready || !passed || Platform.OS !== 'android' || useSettings.getState().backgroundAsked) return;
    const t = setTimeout(() => {
      useSettings.getState().setBackgroundAsked();
      Alert.alert(
        'Que PyroHorns siga funcionando',
        'El dispositivo puede cerrar la app para ahorrar batería. Permite que siga en segundo plano (después lo encuentras en Perfil → Segundo plano y diagnóstico).',
        [
          { text: 'Ahora no', style: 'cancel' },
          { text: 'Sin ahorro de batería', onPress: () => openBackgroundSettings('battery') },
          ...(esHuawei() ? [{ text: 'Permitir en segundo plano', onPress: () => openBackgroundSettings('startup') }] : []),
        ],
      );
    }, 8000);
    return () => clearTimeout(t);
  }, [ready, passed]);

  // Acceso «PyroHorns Voz» (botón de huella): se ofrece instalarlo una vez y, si la app trae una versión más nueva, actualizarlo (una vez por versión).
  useEffect(() => {
    if (!ready || Platform.OS !== 'android' || firstRun.current) return;
    const t = setTimeout(() => {
      const prompt = voiceAccessPrompt(voiceAccessStatus(), voiceAccessOffered(), useSettings.getState().voiceAccessAsked);
      if (!prompt) return;
      useSettings.getState().setVoiceAccessAsked(prompt.key);
      const update = prompt.kind === 'update';
      Alert.alert(
        update ? 'Actualizar el acceso de voz' : 'Acceso de voz para el botón de huella',
        update
          ? 'Hay una versión nueva de la mini-app «PyroHorns Voz». Actualízala para que el botón de huella siga abriendo el orbe. Android te pedirá confirmar.'
          : 'Instala la mini-app «PyroHorns Voz»: así el botón de huella abre solo el orbe de voz, sin la app completa. Android te pedirá confirmar la instalación.',
        [{ text: 'Ahora no', style: 'cancel' }, { text: update ? 'Actualizar' : 'Instalar', onPress: installVoiceAccessFlow }],
      );
    }, 10000);
    return () => clearTimeout(t);
  }, [ready]);

  if (!fontsLoaded) return null;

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
        ) : boot === 'loading' ? (
          // Abriendo la base: sin pantalla de error mientras tanto; el pase ya puede pedir la huella encima.
          <View style={{ flex: 1, backgroundColor: palette[scheme].bg }} />
        ) : (
          <RestoreScreen />
        )}
        <TransferBanner />
        {boot === 'ready' ? <LocalPreviewHost /> : null}
        <AppLockGate />
        <DialogHost />
      </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
