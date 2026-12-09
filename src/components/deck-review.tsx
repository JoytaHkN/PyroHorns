/** Repaso espaciado de un mazo de tarjetas (pregunta → respuesta). */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { nextLabels, studyQueue, type Grade } from '@/lib/srs';
import { useIdiomas } from '@/store/idiomas';
import type { Deck } from '@/store/mazos';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { T } from './text';

export function DeckReview({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const pal = usePalette();
  const cards = useIdiomas((s) => s.cards);
  const byId = useMemo(() => new Map(deck.cards.map((c) => [c.id, c])), [deck]);
  const [queue] = useState(() => studyQueue(deck.cards.map((c) => c.id), cards, Date.now(), 12));
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const card = byId.get(queue[at] ?? '');
  const finish = (
    <Glass style={{ borderRadius: 18, padding: 16, gap: 8 }}>
      <T weight="semibold">{queue.length ? '¡Terminaste por hoy!' : 'No hay tarjetas para repasar ahora.'}</T>
      <Pressable onPress={onClose} accessibilityRole="button">
        <T weight="semibold">Cerrar</T>
      </Pressable>
    </Glass>
  );
  if (!card) return finish;
  const answer = (grade: Grade) => {
    useIdiomas.getState().grade(card.id, grade);
    setShown(false);
    setAt((n) => n + 1);
  };
  return (
    <Glass raised style={{ borderRadius: 22, padding: 16, gap: 12 }}>
      <T size={12} tone="muted">{`${deck.name} · tarjeta ${at + 1} de ${queue.length}`}</T>
      <T size={20} weight="semibold">{card.q}</T>
      {shown ? (
        <>
          <T size={16}>{card.a}</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['Otra vez', 'Difícil', 'Bien', 'Fácil'] as const).map((label, g) => (
              <Pressable key={label} onPress={() => answer(g as Grade)} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', borderRadius: 14, paddingVertical: 8, backgroundColor: g === 2 ? pal.ink : pal.surface2 }}>
                <T size={13} weight="semibold" style={g === 2 ? { color: pal.bg } : undefined}>{label}</T>
                <T size={10} tone={g === 2 ? undefined : 'muted'} style={g === 2 ? { color: pal.bg } : undefined}>{nextLabels(cards[card.id], Date.now())[g]}</T>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <Pressable onPress={() => setShown(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: pal.ink }}>
          <T size={13} weight="semibold" style={{ color: pal.bg }}>Mostrar la respuesta</T>
        </Pressable>
      )}
    </Glass>
  );
}
