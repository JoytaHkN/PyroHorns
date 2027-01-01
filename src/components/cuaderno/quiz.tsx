/** Cuestionario de opción múltiple (como el de better-vault): una pregunta por vez, con pista, explicación y puntaje. */
import { useState } from 'react';
import { COLOR_ERROR } from '@/theme/tokens';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import type { Question } from '@/lib/cuaderno';
import { usePalette } from '@/theme/use-palette';

export function QuizPlay({ questions, onExit }: { questions: Question[]; onExit?: () => void }) {
  const pal = usePalette();
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const [score, setScore] = useState(0);
  const q = questions[at];

  if (!q) {
    const percent = Math.round((score / questions.length) * 100);
    return (
      <Glass raised style={{ borderRadius: 20, padding: 16, gap: 10 }}>
        <T size={22} weight="bold">{`${score} de ${questions.length} · ${percent} %`}</T>
        <T size={13} tone="muted">{percent >= 80 ? '¡Muy bien! Dominas este material.' : percent >= 50 ? 'Vas bien. Repasa lo que fallaste y vuelve a intentarlo.' : 'Todavía falta: lee las fuentes y prueba de nuevo.'}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill small primary label="Repetir" onPress={() => (setAt(0), setScore(0), setPicked(null), setHint(false))} />
          {onExit ? <Pill small label="Cerrar" onPress={onExit} /> : null}
        </View>
      </Glass>
    );
  }

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.answer) setScore((n) => n + 1);
  };
  const next = () => (setAt(at + 1), setPicked(null), setHint(false));

  return (
    <View style={{ gap: 10 }}>
      <T size={12} tone="muted">{`Pregunta ${at + 1} de ${questions.length} · ${score} correctas`}</T>
      <T size={17} weight="semibold" selectable>{q.q}</T>
      {q.options.map((o, i) => {
        const done = picked !== null;
        const right = done && i === q.answer;
        const wrong = done && i === picked && i !== q.answer;
        return (
          <Pressable hitSlop={8} key={i} onPress={() => choose(i)} accessibilityRole="button" accessibilityLabel={`${'ABCD'[i]}. ${o}`} accessibilityState={{ selected: picked === i }} style={{ borderRadius: 16, borderWidth: 1.5, borderColor: right ? '#16A34A' : wrong ? COLOR_ERROR : pal.line, backgroundColor: right ? 'rgba(22,163,74,0.12)' : wrong ? 'rgba(229,72,77,0.12)' : 'transparent', padding: 12, flexDirection: 'row', gap: 10 }}>
            <T weight="bold">{'ABCD'[i]}</T>
            <T style={{ flex: 1 }}>{o}</T>
          </Pressable>
        );
      })}
      {picked === null && q.hint ? (
        hint ? <T size={13} tone="muted">{`💡 ${q.hint}`}</T> : <Pill small label="💡 Pista" onPress={() => setHint(true)} />
      ) : null}
      {picked !== null ? (
        <Glass style={{ borderRadius: 14, padding: 12, gap: 6 }}>
          <T weight="semibold">{picked === q.answer ? '¡Correcto!' : `Era la ${'ABCD'[q.answer]}.`}</T>
          {q.why ? <T size={13}>{q.why}</T> : null}
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label={at + 1 < questions.length ? 'Siguiente' : 'Ver mi puntaje'} onPress={next} />
          </View>
        </Glass>
      ) : null}
    </View>
  );
}
