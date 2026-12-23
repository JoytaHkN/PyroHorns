/** Sesión corta de estudio: 5 tarjetas para voltear, un mini quiz y un cierre con puntos y racha. */
import { useMemo, useState } from 'react';
import { COLOR_ERROR } from '@/theme/tokens';
import { Pressable, View } from 'react-native';
import { FlashCard3D } from '@/components/cuaderno/flashcard-3d';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { buildQuiz, shuffle, streakOf, xpFor } from '@/lib/estudio-progreso';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Bar } from './ui';

type Phase = 'cards' | 'quiz' | 'result';

export function StudySession({ name, cards, colors, onClose }: { name: string; cards: { q: string; a: string }[]; colors: [string, string]; onClose: () => void }) {
  const pal = usePalette();
  const seed = useMemo(() => Date.now() % 100000, []);
  const deck = useMemo(() => shuffle(cards, seed).slice(0, 5), [cards, seed]);
  const quiz = useMemo(() => buildQuiz(cards, 4, seed), [cards, seed]);
  const [phase, setPhase] = useState<Phase>('cards');
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knew, setKnew] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);

  const total = deck.length + quiz.length;
  const doneSteps = phase === 'cards' ? i : phase === 'quiz' ? deck.length + i : total;

  const finish = () => {
    const settings = useSettings.getState();
    settings.markCiberDay();
    settings.addCiberXp(xpFor(knew, correct));
    setPhase('result');
  };
  const nextCard = (know: boolean) => {
    if (know) setKnew((n) => n + 1);
    setFlipped(false);
    if (i + 1 < deck.length) setI(i + 1);
    else if (quiz.length) {
      setPhase('quiz');
      setI(0);
    } else finish();
  };
  const nextQuestion = () => {
    setPicked(null);
    if (i + 1 < quiz.length) setI(i + 1);
    else finish();
  };

  if (phase === 'result') {
    const s = useSettings.getState();
    const streak = streakOf(s.ciberDays, Date.now());
    return (
      <Glass raised style={{ borderRadius: 24, padding: 20, gap: 10, alignItems: 'center' }}>
        <T size={44}>🏆</T>
        <T size={20} weight="bold">¡Sesión completa!</T>
        <T tone="muted" style={{ textAlign: 'center' }}>{`Sabías ${knew} de ${deck.length} tarjetas y acertaste ${correct} de ${quiz.length} preguntas.`}</T>
        <T size={16} weight="semibold">{`+${xpFor(knew, correct)} puntos · ${s.ciberXp} en total`}</T>
        <T size={14}>{`🔥 Racha: ${streak} ${streak === 1 ? 'día' : 'días'}`}</T>
        <Pill primary label="Listo" onPress={onClose} />
      </Glass>
    );
  }
  const q = quiz[i];
  return (
    <Glass raised style={{ borderRadius: 24, padding: 16, gap: 12 }}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T size={12} tone="muted">{`${name} · ${phase === 'cards' ? 'Tarjetas' : 'Mini quiz'}`}</T>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Salir de la sesión"><T size={12} tone="muted">Salir ✕</T></Pressable>
        </View>
        <Bar pct={(doneSteps / total) * 100} colors={colors} />
      </View>
      {phase === 'cards' && deck[i] ? (
        <>
          <FlashCard3D key={`${seed}-${i}`} q={deck[i]!.q} a={deck[i]!.a} category={name} onFlip={setFlipped} />
          {flipped ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Pill label="Repasar" onPress={() => nextCard(false)} /></View>
              <View style={{ flex: 1 }}><Pill primary label="Lo sabía" onPress={() => nextCard(true)} /></View>
            </View>
          ) : (
            <T size={12} tone="muted" style={{ textAlign: 'center' }}>Toca la tarjeta para ver la respuesta</T>
          )}
        </>
      ) : null}
      {phase === 'quiz' && q ? (
        <View style={{ gap: 8 }}>
          <T weight="semibold" style={{ lineHeight: 22 }}>{q.q}</T>
          {q.options.map((opt, k) => {
            const reveal = picked !== null;
            const good = reveal && k === q.answer;
            const bad = reveal && k === picked && k !== q.answer;
            return (
              <Pressable
                key={k}
                disabled={reveal}
                onPress={() => {
                  setPicked(k);
                  if (k === q.answer) setCorrect((n) => n + 1);
                }}
                accessibilityRole="button"
                style={{ borderRadius: 14, borderWidth: 2, borderColor: good ? '#2fbf71' : bad ? COLOR_ERROR : pal.line, backgroundColor: good ? 'rgba(47,191,113,0.16)' : bad ? 'rgba(229,72,77,0.14)' : pal.surface, padding: 12 }}
              >
                <T size={13}>{opt}</T>
              </Pressable>
            );
          })}
          {picked !== null ? <Pill primary label={i + 1 < quiz.length ? 'Siguiente' : 'Terminar'} onPress={nextQuestion} /> : null}
        </View>
      ) : null}
    </Glass>
  );
}
