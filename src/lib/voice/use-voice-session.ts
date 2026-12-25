/** Une la sesión de voz (P34) con el micrófono, el chat y la voz del teléfono. La usan el modo de voz y el orbe de fuera. */
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { send, stop } from '@/lib/engine';
import { useSeconds } from '@/lib/use-seconds';
import { waitingText } from '@/lib/waiting';
import { useChat } from '@/store/chat';
import { useEngine } from '@/store/engine';
import { addVoiceLevelListener, keepScreenOn } from '@pyrohorns/llama';
import { discardMic, listen, stopMic } from './listen';
import { goesToWeb } from './names';
import { refineTranscript } from './refine';
import { replyFrom, speakableText } from './sentences';
import { createVoiceSession, type VoiceDeps, type VoicePhase, type VoiceState } from './session';
import { queueSpeech, stopSpeaking, warmSpeech } from './speak';
import { cleanTranscript } from './text';

/** Silencio que cierra una frase al conversar (P34-6); en el chat son 2,5 s. */
const SILENCE_SECONDS = 1.5;

export const PHASE_LABELS: Record<VoicePhase, string> = { listening: 'Te escucho', transcribing: 'Pasando a texto…', thinking: 'Pensando…', speaking: 'Hablando…' };
const HINTS: Record<VoicePhase, string> = {
  listening: 'Habla; al hacer una pausa respondo. Toca la franja si ya terminaste.',
  transcribing: 'Un momento…',
  thinking: 'Toca la franja para detener.',
  speaking: 'Toca la franja para interrumpir.',
};

const conversation = () => {
  const chat = useChat.getState();
  return chat.conversations.find((c) => c.id === chat.activeId);
};

/** Une la sesión de voz con el micrófono, el chat y la voz del teléfono. */
function phoneDeps(globe: { current: boolean }): VoiceDeps {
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
    searches: (text) => globe.current && goesToWeb(text),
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
      const done = keepWorking('Leyendo la respuesta…', '', { notify: false, maxMs: 5 * 60_000 });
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

export function useVoiceSession(initialWeb = false) {
  const [web, setWeb] = useState(initialWeb);
  const globe = useRef(initialWeb);
  const toggleWeb = () => {
    globe.current = !globe.current;
    diag('modo_voz', 'globo', { activo: globe.current });
    setWeb(globe.current);
  };
  const [state, setState] = useState<VoiceState>({ phase: 'listening' });
  const session = useRef<ReturnType<typeof createVoiceSession> | null>(null);

  // Lo que se diga en este modo: los mensajes posteriores a su apertura.
  // Al retomar una conversación, la última respuesta se vuelve a mostrar.
  const openedAt = useRef(Math.max(0, (conversation()?.messages.length ?? 0) - 1));
  const activeId = useChat((s) => s.activeId);
  const conv = useChat((s) => s.conversations.find((c) => c.id === s.activeId));
  const answer = conv?.messages.slice(openedAt.current).filter((m) => m.role === 'assistant').pop();
  const searching = useEngine((s) => s.searching);
  const loading = useEngine((s) => s.loading);
  const seconds = useSeconds(state.phase === 'thinking');

  useEffect(() => {
    keepScreenOn(true);
    diag('modo_voz', 'abrir');
    const voice = createVoiceSession(phoneDeps(globe), (patch) => {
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
    void warmSpeech();
    return () => {
      offLevel();
      app.remove();
      voice.close();
      diag('modo_voz', 'cerrar');
      keepScreenOn(false);
    };
  }, []);

  return {
    state,
    /** Globo: lo que se diga busca en internet (P18), hasta apagarlo o cerrar. */
    web,
    toggleWeb,
    activeId,
    answer,
    text: answer ? speakableText(answer.content) : '',
    hint:
      state.error ??
      (state.phase === 'thinking'
        ? `${waitingText({ searching, loading, thinkingWords: 0, writingWords: 0, seconds })} Toca el orbe para detener.`
        : HINTS[state.phase]),
    title: state.error ? 'No se pudo escuchar' : PHASE_LABELS[state.phase],
    /** Estado del orbe. */
    orb: state.error ? ('idle' as const) : state.phase === 'transcribing' ? ('thinking' as const) : state.phase,
    tap: () => session.current?.tap(),
  };
}
