import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoiceSession } from '@/lib/voice/use-voice-session';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { setLightBars } from '@pyrohorns/llama';
import { BAND_HEIGHT } from './band';
import { Aurora, Glass, useGlass } from './glass';
import { Icon } from './icons';
import { AssistantActions } from './message';
import { SpeechBand } from './siri-orb';
import { T } from './text';
import { WebToggle } from './web-toggle';

/** Pantalla completa del modo de voz (P34, P35): la franja de arriba escucha y responde (P65); la ✕ sale. */
export function VoiceMode({ onClose, web }: { onClose: () => void; web?: boolean }) {
  const pal = usePalette();
  const look = useGlass();
  const insets = useSafeAreaInsets();
  const voice = useVoiceSession(web);
  useEffect(() => Keyboard.dismiss(), []);

  // Arriba la franja es oscura también en el tema claro: la hora y la batería van en claro mientras dure.
  useEffect(() => {
    setLightBars(false);
    return () => setLightBars(useSettings.getState().scheme === 'light');
  }, []);

  // «Atrás» sale del modo de voz, no de la conversación.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  const tapLabel = voice.state.phase === 'listening' ? 'Terminar de hablar' : 'Interrumpir la respuesta';

  // Una capa de la propia pantalla (no un Modal): «pantalla encendida» va en la ventana principal.
  return (
    <View style={{ position: 'absolute', inset: 0, zIndex: 100 } as object}>
      <View style={{ flex: 1, backgroundColor: look.base, paddingBottom: insets.bottom + 16 }}>
        <Aurora />
        <StatusBar style="light" />
        <Pressable onPress={voice.tap} accessibilityRole="button" accessibilityLabel={tapLabel}>
          {/* Una superficie nueva en cada paso: en el Huawei el orbe dejaba de verse tras la primera respuesta aunque
              seguía dibujándose (capturas del 2026-11-30). */}
          <SpeechBand key={voice.state.phase} height={BAND_HEIGHT} state={voice.orb} />
        </Pressable>
        <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 20, paddingTop: 12 }}>
          <T weight="bold" size={22}>
            {voice.title}
          </T>
          <T size={13} tone="muted" style={{ textAlign: 'center' }}>
            {voice.hint}
          </T>
        </View>

        {/* Todo el espacio central también corta o interrumpe: la franja sola es un blanco pequeño. */}
        <ScrollView style={{ flex: 1, marginTop: 12 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20 }}>
          <Pressable onPress={voice.tap} accessible={false} style={{ flex: 1, justifyContent: 'center', gap: 6 }}>
            {voice.state.heard || voice.text ? (
              <Glass style={{ padding: 12, gap: 6 }}>
                {voice.state.heard ? (
                  <T size={13} tone="muted" style={{ textAlign: 'center' }}>
                    «{voice.state.heard}»
                  </T>
                ) : null}
                {voice.text ? (
                  <T size={14} style={{ textAlign: 'center' }}>
                    {voice.text}
                  </T>
                ) : null}
              </Glass>
            ) : null}
            {voice.answer && voice.activeId ? <AssistantActions m={voice.answer} convId={voice.activeId} /> : null}
          </Pressable>
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 12, paddingHorizontal: 20 }}>
        <WebToggle on={voice.web} onPress={voice.toggleWeb} />
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Salir del modo de voz"
          hitSlop={8}
          style={({ pressed }) => ({
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: look.border,
            backgroundColor: pressed ? pal.line : look.chip,
          })}
        >
          <Icon name="close" size={24} color={pal.text} />
        </Pressable>
        </View>
      </View>
    </View>
  );
}
