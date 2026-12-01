/**
 * El orbe fuera de la app (P40): una pantalla transparente sobre lo que se estaba viendo. Baja desde arriba, escucha y
 * responde; tocar fuera, la ✕ o «atrás» la cierran. Comparte conversaciones y motor con la app.
 */
import '../global.css';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, useFonts } from '@expo-google-fonts/outfit';
import { LinearGradient } from 'expo-linear-gradient';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StatusBar, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Uniwind } from 'uniwind';
import { Glass, useGlass } from '@/components/glass';
import { Icon } from '@/components/icons';
import { AssistantActions } from '@/components/message';
import { SiriOrb } from '@/components/siri-orb';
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

// P63: más pequeño y más arriba (pedido por el usuario): con ventanas flotantes abiertas el orbe se veía cortado.
const SIZE = 150;
/** El resplandor (15 % de cada lado) puede quedar bajo la barra de estado: la esfera empieza justo debajo. */
const GLOW = Math.round(SIZE * 0.12);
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

/** La entrada desde arriba, como una gota que se redondea. */
function Drop({ children }: { children: React.ReactNode }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }).start();
  }, [t]);
  const style = {
    opacity: t.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) },
      { scaleX: t.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
      { scaleY: t.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] }) },
    ],
  };
  return <Animated.View style={[{ alignItems: 'center' }, style]}>{children}</Animated.View>;
}

function Conversation() {
  const voice = useVoiceSession();
  return (
    <>
      <Drop>
        <Pressable onPress={voice.tap} accessibilityRole="button" accessibilityLabel="Orbe: terminar o interrumpir">
          <SiriOrb size={SIZE} state={voice.orb} />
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

  if (boot !== 'ready' && boot !== 'loading') return <Card title="PyroHorns está bloqueada" subtitle="Abre la app para desbloquear tus conversaciones." />;
  if (!ready) return <Card title="Abriendo…" subtitle="Un momento." />;
  if (!voiceModelInstalled()) return <Card title="Falta la voz" subtitle="Instálala en PyroHorns → Ajustes → Voz." />;
  return <Conversation />;
}

export function AssistantRoot() {
  const [fontsLoaded] = useFonts({ Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, JetBrainsMono_400Regular });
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

  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
        <StatusBar barStyle="light-content" />
        <Pressable onPress={closeAssistant} accessibilityLabel="Cerrar el orbe" style={{ flex: 1 }}>
          <LinearGradient colors={['rgba(0,0,0,0.78)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '75%' }} />
          <View style={{ paddingTop: Math.max(0, (StatusBar.currentHeight ?? 24) - GLOW), gap: 2 }}>
            <Content />
          </View>
        </Pressable>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
