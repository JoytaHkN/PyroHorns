/** Oír una frase y grabarte repitiéndola: te dice la nota y las palabras a corregir. */
import { useEffect, useRef, useState } from 'react';
import { COLOR_ERROR } from '@/theme/tokens';
import { Pressable, View } from 'react-native';
import { languageById } from '@/data/idiomas';
import { hear, sayIt, stopHearing, stopSaying } from '@/lib/idiomas-voz';
import { scoreSpeech, type Scored, type SpeechLang } from '@/lib/pronounce';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { T } from './text';

function Pill({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: strong ? pal.ink : pal.surface2 }}>
      <T size={13} weight="semibold" style={strong ? { color: pal.bg } : undefined}>{label}</T>
    </Pressable>
  );
}

export function SayPanel({ lang, target, onScore }: { lang: SpeechLang; target: string; onScore?: (grade: number) => void }) {
  const [state, setState] = useState<'idle' | 'listening' | 'working'>('idle');
  const [result, setResult] = useState<(Scored & { heard: string }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const mic = useRef(false);
  const audio = languageById(lang)?.listen !== false;
  useEffect(() => () => {
    stopHearing();
    // Al cerrar la tarjeta no se deja el micrófono escuchando.
    if (mic.current) void stopSaying();
  }, []);
  // Otra frase: se borra la nota de la anterior.
  useEffect(() => {
    setResult(null);
    setProblem(null);
  }, [target]);

  const play = (slow: boolean) => void hear(target, lang, slow).then(setProblem);
  const record = () => {
    if (state === 'listening') {
      setState('working');
      void stopSaying();
      return;
    }
    if (state !== 'idle') return;
    setProblem(null);
    setResult(null);
    setState('listening');
    mic.current = true;
    sayIt(lang)
      .then((heard) => {
        const scored = scoreSpeech(target, heard, lang);
        setResult({ ...scored, heard });
        onScore?.(scored.grade);
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : 'No se pudo escuchar.'))
      .finally(() => {
        mic.current = false;
        setState('idle');
      });
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {audio ? (
          <>
            <Pill label="🔊 Oír" onPress={() => play(false)} />
            <Pill label="🐢 Más lento" onPress={() => play(true)} />
          </>
        ) : null}
        <Pill label={state === 'listening' ? '■ Terminar' : state === 'working' ? 'Calificando…' : audio ? '🎤 Repetir' : '🎤 Decirlo'} strong onPress={record} />
      </View>
      {problem ? <T size={12} tone="muted">{problem}</T> : null}
      {result ? (
        <Glass style={{ borderRadius: 14, padding: 10, gap: 4 }}>
          <T weight="semibold">{`Nota ${result.grade} de 5${result.grade === 5 ? ' · ¡muy bien!' : result.grade >= 3 ? ' · casi' : ' · sigue practicando'}`}</T>
          <T size={13}>
            {result.words.map((w, i) => (
              <T key={i} size={13} weight={w.ok ? 'regular' : 'semibold'} style={w.ok ? undefined : { color: COLOR_ERROR }}>{`${w.word} `}</T>
            ))}
          </T>
          <T size={12} tone="muted">{result.heard.trim() ? `Se entendió: «${result.heard.trim()}»` : 'No se escuchó nada: acércate al micrófono.'}</T>
          <T size={11} tone="muted">La nota la pone un reconocedor de voz, no una persona: sirve de guía, no como examen.</T>
        </Glass>
      ) : null}
    </View>
  );
}
