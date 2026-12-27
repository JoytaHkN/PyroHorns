/**
 * El orbe fuera de la app (P40): una pantalla transparente sobre lo que se estaba viendo. Baja desde arriba, escucha y
 * responde; tocar fuera, la ✕ o «atrás» la cierran. Comparte conversaciones y motor con la app.
 */
import '../global.css';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { Sora_400Regular, Sora_500Medium, Sora_600SemiBold, Sora_700Bold, useFonts } from '@expo-google-fonts/sora';
import { LinearGradient } from 'expo-linear-gradient';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StatusBar, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Uniwind } from 'uniwind';
import { Glass, useGlass } from '@/components/glass';
import { Icon } from '@/components/icons';
import { AssistantActions } from '@/components/message';
import { BAND_HEIGHT } from '@/components/band';
import { SpeechBand } from '@/components/siri-orb';
import { WebToggle } from '@/components/web-toggle';
import { T } from '@/components/text';
import { registerPhone, setupDiagnostics } from '@/lib/startup';
import { diag } from '@/lib/diag-log';
import { voiceModelInstalled } from '@/lib/voice/model';
import { useVoiceSession } from '@/lib/voice/use-voice-session';
import { useBoot } from '@/store/boot';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { closeAssistant } from '@pyrohorns/llama';
import { DialogHost } from '@/components/dialog';
import { applyThemeVariables } from '@/theme/apply';
import { useTheme } from '@/theme/use-palette';

/** Conversación del último orbe de fuera, y cuánto tiempo se puede retomar. */
let lastOutside: string | null = null;
const RESUME_MS = 5 * 60_000;

function Card({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  const pal = usePalette();
  const look = useGlass();
  return (
    // Tocar la tarjeta no cierra: solo lo de fuera.
    <Pressable onPress={() => {}} style={{ marginHorizontal: 14 }}>
      {/* Fondo casi opaco: detrás está otra app y el texto tiene que leerse. */}
      <View style={{ borderRadius: 24, backgroundColor: look.base, opacity: 0.97 }}>
      <Glass style={{ borderRadius: 24, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="bold" size={16}>
            {title}
          </T>
          <T size={12} tone="muted">
            {subtitle}
          </T>
        </View>
        <Pressable
          onPress={closeAssistant}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          hitSlop={8}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.surface2 }}
        >
          <Icon name="close" size={20} color={pal.text} />
        </Pressable>
      </View>
      {children}
      </Glass>
      </View>
    </Pressable>
  );
}

/** La entrada desde arriba: la franja baja desde el borde. */
function Drop({ children }: { children: React.ReactNode }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: 1, friction: 8, tension: 60, useNativeDriver: true }).start();
  }, [t]);
  const style = {
    opacity: t.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-BAND_HEIGHT, 0] }) }],
  };
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Sin franja (aviso de app bloqueada o sin voz), la tarjeta no puede quedar bajo la barra de estado. */
function Notice(props: { title: string; subtitle: string }) {
  return (
    <View style={{ paddingTop: (StatusBar.currentHeight ?? 24) + 8 }}>
      <Card {...props} />
    </View>
  );
}

function Conversation() {
  const voice = useVoiceSession();
  return (
    <>
      <Drop>
        <Pressable onPress={voice.tap} accessibilityRole="button" accessibilityLabel="Franja de voz: terminar o interrumpir">
          <SpeechBand height={BAND_HEIGHT} state={voice.orb} />
        </Pressable>
      </Drop>
      <View style={{ alignItems: 'center' }}>
        <WebToggle on={voice.web} onPress={voice.toggleWeb} />
      </View>
      <Card title={voice.title} subtitle={voice.hint}>
        {voice.state.heard || voice.text || voice.answer ? (
          <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 6 }}>
            {voice.state.heard ? (
              <T size={13} tone="muted">
                «{voice.state.heard}»
              </T>
            ) : null}
            {voice.text ? <T size={14}>{voice.text}</T> : null}
            {voice.answer && voice.activeId ? <AssistantActions m={voice.answer} convId={voice.activeId} /> : null}
          </ScrollView>
        ) : null}
      </Card>
    </>
  );
}

function Content() {
  const boot = useBoot((s) => s.state);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (boot !== 'ready') return;
    // Cada llamada desde fuera empieza una conversación nueva, como un asistente; pero si Android reabre el orbe al poco
    // (al bloquear o cambiar de app), sigue la misma para no perder de vista la respuesta (casilla 65).
    const chat = useChat.getState();
    const recent = chat.conversations.find((c) => c.id === lastOutside && Date.now() - c.updatedAt < RESUME_MS);
    chat.select(recent?.id ?? null);
    setReady(true);
    return useChat.subscribe((s) => {
      if (s.activeId) lastOutside = s.activeId;
    });
  }, [boot]);

  if (boot !== 'ready' && boot !== 'loading') return <Notice title="PyroHorns está bloqueada" subtitle="Abre la app para desbloquear tus conversaciones." />;
  if (!ready) return <Notice title="Abriendo…" subtitle="Un momento." />;
  if (!voiceModelInstalled()) return <Notice title="Falta la voz" subtitle="Instálala en PyroHorns → Perfil → Voz y dictado." />;
  return <Conversation />;
}

export function AssistantRoot() {
  const [fontsLoaded] = useFonts({ Sora_400Regular, Sora_500Medium, Sora_600SemiBold, Sora_700Bold, JetBrainsMono_400Regular });
  const scheme = useSettings((s) => s.scheme);

  useEffect(() => {
    setupDiagnostics();
    registerPhone();
    void useBoot.getState().start();
    diag('orbe', 'abrir');
    return () => diag('orbe', 'cerrar');
  }, []);
  useEffect(() => {
    Uniwind.setTheme(scheme);
  }, [scheme]);
  const theme = useTheme();
  useEffect(() => applyThemeVariables(theme), [theme]);

  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
        <StatusBar barStyle="light-content" />
        <Pressable onPress={closeAssistant} accessibilityLabel="Cerrar la voz" style={{ flex: 1 }}>
          <LinearGradient colors={['rgba(0,0,0,0.78)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '75%' }} />
          <View style={{ gap: 2 }}>
            <Content />
          </View>
        </Pressable>
        {/* Un aviso (por ejemplo, «el modelo no cabe») también puede salir desde aquí. */}
        <DialogHost />
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
