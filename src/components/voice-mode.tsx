import { useEffect } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoiceSession } from '@/lib/voice/use-voice-session';
import { usePalette } from '@/theme/use-palette';
import { Aurora, Glass, useGlass } from './glass';
import { Icon } from './icons';
import { AssistantActions } from './message';
import { SiriOrb } from './siri-orb';
import { T } from './text';
import { WebToggle } from './web-toggle';

/** Lienzo del orbe; la esfera ocupa el 70 %. */
const SIZE = 300;

/** Pantalla completa del modo de voz (P34, P35): el orbe escucha y responde; la ✕ sale. */
export function VoiceMode({ onClose, web }: { onClose: () => void; web?: boolean }) {
  const pal = usePalette();
  const look = useGlass();
  const insets = useSafeAreaInsets();
  const voice = useVoiceSession(web);
  useEffect(() => Keyboard.dismiss(), []);

  // «Atrás» sale del modo de voz, no de la conversación.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  // Una capa de la propia pantalla (no un Modal): «pantalla encendida» va en la ventana principal.
  return (
    <View style={{ position: 'absolute', inset: 0, zIndex: 100 } as object}>
      <View style={{ flex: 1, backgroundColor: look.base, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16, paddingHorizontal: 20 }}>
        <Aurora />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T weight="bold" size={22}>
            {voice.title}
          </T>
          <T size={13} tone="muted" style={{ textAlign: 'center' }}>
            {voice.hint}
          </T>
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Pressable
            onPress={voice.tap}
            accessibilityRole="button"
            accessibilityLabel={voice.state.phase === 'listening' ? 'Terminar de hablar' : 'Interrumpir la respuesta'}
            style={{ width: SIZE, height: SIZE }}
          >
            {/* Una superficie nueva en cada paso: en el Huawei el orbe dejaba de verse tras la primera respuesta aunque
                seguía dibujándose (capturas del 2026-11-30). */}
            <SiriOrb key={voice.state.phase} size={SIZE} state={voice.orb} />
          </Pressable>
        </View>

        <ScrollView style={{ maxHeight: 220, flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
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
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 12 }}>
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
