import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Keyboard, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keepWorking } from '@/lib/background';
import { send, stop } from '@/lib/engine';
import { errorSummary } from '@/lib/log';
import { diag } from '@/lib/diag-log';
import { discardMic, listen, stopMic } from '@/lib/voice/listen';
import { refineTranscript } from '@/lib/voice/refine';
import { useSeconds } from '@/lib/use-seconds';
import { waitingText } from '@/lib/waiting';
import { replyFrom, speakableText } from '@/lib/voice/sentences';
import { createVoiceSession, type VoiceDeps, type VoicePhase, type VoiceState } from '@/lib/voice/session';
import { queueSpeech, stopSpeaking } from '@/lib/voice/speak';
import { cleanTranscript } from '@/lib/voice/text';
import { useChat } from '@/store/chat';
import { useEngine } from '@/store/engine';
import { usePalette } from '@/theme/use-palette';
import { addVoiceLevelListener, keepScreenOn } from '@pyrohorns/llama';
import { Icon } from './icons';
import { AssistantActions } from './message';
import { SiriOrb } from './siri-orb';
import { T } from './text';

/** Silencio que cierra una frase en este modo (P34-6); en el chat son 2,5 s. */
const SILENCE_SECONDS = 1.5;
/** Lienzo del orbe; la esfera ocupa el 70 %. */
const SIZE = 300;

const LABELS: Record<VoicePhase, string> = { listening: 'Te escucho', transcribing: 'Pasando a texto…', thinking: 'Pensando…', speaking: 'Hablando…' };
const HINTS: Record<VoicePhase, string> = {
  listening: 'Habla; al hacer una pausa respondo. Toca el círculo si ya terminaste.',
  transcribing: 'Un momento…',
  thinking: 'Toca el círculo para detener.',
  speaking: 'Toca el círculo para interrumpir.',
};

const conversation = () => {
  const chat = useChat.getState();
  return chat.conversations.find((c) => c.id === chat.activeId);
};

/** Une la sesión de voz con el micrófono, el chat y la voz del teléfono. */
function phoneDeps(): VoiceDeps {
  /** Mensajes que había antes de enviar lo último que se dijo. */
  let count = 0;
  return {
    async listen() {
      const { raw } = await listen(SILENCE_SECONDS);
      const heard = cleanTranscript(raw);
      if (!heard) return { text: '' };
      const refined = refineTranscript(heard);
      return { text: refined.text, ...(refined.changed ? { heard } : {}) };
    },
    stopMic: () => void stopMic(),
    discardMic: () => void discardMic(),
    async send(text, web, heard) {
      const current = conversation();
      count = current?.messages.length ?? 0;
      await send(text, current?.id, { web, ...(heard ? { heard } : {}) });
    },
    reply: () => {
      const current = conversation();
      return current ? replyFrom(current.messages, count) : null;
    },
    watch: (onChange) => useChat.subscribe(onChange),
    // La lectura sigue aunque se bloquee el teléfono (P41); el micrófono no.
    say: (sentence, ended) => {
      const done = keepWorking('Leyendo la respuesta…');
      queueSpeech(sentence, () => {
        done();
        ended();
      });
    },
    hush: stopSpeaking,
    cancel: () => {
      const current = conversation();
      if (current) stop(current.id);
    },
    foreground: () =>
      new Promise((resolve) => {
        if (AppState.currentState === 'active') return resolve();
        const sub = AppState.addEventListener('change', (state) => {
          if (state !== 'active') return;
          sub.remove();
          resolve();
        });
      }),
  };
}

/** Pantalla completa del modo de voz (P34, P35): un círculo que escucha y responde; la ✕ sale. */
export function VoiceMode({ onClose }: { onClose: () => void }) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<VoiceState>({ phase: 'listening' });
  const session = useRef<ReturnType<typeof createVoiceSession> | null>(null);

  // Lo que se diga en este modo: los mensajes posteriores a su apertura.
  const openedAt = useRef(conversation()?.messages.length ?? 0);
  const activeId = useChat((s) => s.activeId);
  const conv = useChat((s) => s.conversations.find((c) => c.id === s.activeId));
  const answer = conv?.messages.slice(openedAt.current).filter((m) => m.role === 'assistant').pop();
  const searching = useEngine((s) => s.searching);
  const loading = useEngine((s) => s.loading);
  const seconds = useSeconds(state.phase === 'thinking');

  // «Atrás» sale del modo de voz, no de la conversación.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  useEffect(() => {
    Keyboard.dismiss();
    keepScreenOn(true);
    diag('modo_voz', 'abrir');
    const voice = createVoiceSession(phoneDeps(), (patch) => {
      if (patch.phase) diag('modo_voz', patch.phase);
      if (patch.error) diag('modo_voz', 'error');
      setState((s) => ({ ...s, ...patch }));
    });
    session.current = voice;
    const offLevel = addVoiceLevelListener((event) => {
      if (event.ended) voice.recorded();
    });
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') voice.background();
    });
    voice.start();
    return () => {
      offLevel();
      app.remove();
      voice.close();
      diag('modo_voz', 'cerrar');
      keepScreenOn(false);
    };
  }, []);

  const text = answer ? speakableText(answer.content) : '';
  // Una capa de la propia pantalla (no un Modal): «pantalla encendida» va en la ventana principal.
  return (
    <View style={{ position: 'absolute', inset: 0, zIndex: 100 } as object}>
      <View style={{ flex: 1, backgroundColor: pal.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16, paddingHorizontal: 20 }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T weight="bold" size={22}>
            {state.error ? 'No se pudo escuchar' : LABELS[state.phase]}
          </T>
          <T size={13} tone="muted" style={{ textAlign: 'center' }}>
            {state.error ??
              (state.phase === 'thinking'
                ? `${waitingText({ searching, loading, thinkingWords: 0, writingWords: 0, seconds })} Toca el círculo para detener.`
                : HINTS[state.phase])}
          </T>
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Pressable
            onPress={() => session.current?.tap()}
            accessibilityRole="button"
            accessibilityLabel={state.phase === 'listening' ? 'Terminar de hablar' : 'Interrumpir la respuesta'}
            style={{ width: SIZE, height: SIZE }}
          >
            <SiriOrb size={SIZE} state={state.error ? 'idle' : state.phase === 'transcribing' ? 'thinking' : state.phase} />
          </Pressable>
        </View>

        <ScrollView style={{ maxHeight: 220, flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
          {state.heard ? (
            <T size={13} tone="muted" style={{ textAlign: 'center' }}>
              «{state.heard}»
            </T>
          ) : null}
          {text ? (
            <T size={14} style={{ textAlign: 'center' }}>
              {text}
            </T>
          ) : null}
          {answer && activeId ? <AssistantActions m={answer} convId={activeId} /> : null}
        </ScrollView>

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Salir del modo de voz"
          hitSlop={8}
          style={({ pressed }) => ({
            alignSelf: 'flex-end',
            marginTop: 12,
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? pal.line : pal.surface2,
          })}
        >
          <Icon name="close" size={24} color={pal.text} />
        </Pressable>
      </View>
    </View>
  );
}
