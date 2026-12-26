/** Preguntas de repaso de una lección: se responde tocando una opción y se ve al tiro si era o no, con la explicación. */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { T } from '@/components/text';
import type { Quiz } from '@/lib/aprender/tipos';
import { usePalette } from '@/theme/use-palette';
import { TONES } from './ui';

export function QuizBlock({ items, onDone }: { items: Quiz[]; onDone: (correct: number) => void }) {
  const pal = usePalette();
  const [answers, setAnswers] = useState<(number | null)[]>(() => items.map(() => null));
  useEffect(() => setAnswers(items.map(() => null)), [items]);
  const finished = answers.every((a) => a !== null);
  const correct = answers.filter((a, i) => a === items[i]!.answer).length;
  useEffect(() => {
    if (finished && items.length) onDone(correct);
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ gap: 14 }}>
      {items.map((q, qi) => {
        const chosen = answers[qi];
        return (
          <View key={qi} style={{ gap: 6 }}>
            <T size={14} weight="semibold">{q.q}</T>
            {q.options.map((o, oi) => {
              const isAnswer = oi === q.answer;
              const picked = chosen === oi;
              const color = chosen === null ? pal.line : isAnswer ? TONES.ok : picked ? TONES.bad : pal.line;
              return (
                <Pressable
                  key={oi}
                  disabled={chosen !== null}
                  onPress={() => setAnswers(answers.map((a, i) => (i === qi ? oi : a)))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: picked, disabled: chosen !== null }}
                  style={{ borderRadius: 12, borderWidth: chosen !== null && (isAnswer || picked) ? 2 : 1, borderColor: color, paddingHorizontal: 12, paddingVertical: 9 }}
                >
                  <T size={13}>{`${chosen !== null && isAnswer ? '✓ ' : chosen !== null && picked ? '✗ ' : ''}${o}`}</T>
                </Pressable>
              );
            })}
            {chosen !== null ? <T size={12} tone="muted">{q.why}</T> : null}
          </View>
        );
      })}
      {finished ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <T size={13} weight="semibold" style={{ flex: 1, color: correct === items.length ? TONES.ok : pal.text }}>
            {`${correct} de ${items.length} correctas`}
          </T>
          <Pressable onPress={() => setAnswers(items.map(() => null))} accessibilityRole="button" hitSlop={8}>
            <T size={12} weight="semibold" style={{ color: pal.ink }}>Repetir</T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
