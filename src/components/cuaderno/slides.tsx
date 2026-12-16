/**
 * Presentación a pantalla completa (P142, rediseño premium): fondo con degradado que cambia de diapositiva en
 * diapositiva, título y viñetas que entran una por una (no todas de golpe) y una barra de progreso arriba. Antes era
 * texto plano estático; la lógica de avance, notas y «con voz» se conserva igual para no romper quien ya la usa.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import type { Slide } from '@/lib/cuaderno';
import { queueSpeech, stopSpeaking } from '@/lib/voice/speak';
import { useTheme } from '@/theme/use-palette';

/** Dos tonos del tema por diapositiva, rotando entre los 4 colores del «orbe» para que cada una se sienta distinta. */
function backgroundOf(orb: readonly string[], at: number): [string, string] {
  const a = orb[at % orb.length]!;
  const b = orb[(at + 1) % orb.length]!;
  return [a, b];
}

export function Presenter({ slides, title, onClose }: { slides: Slide[]; title: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [at, setAt] = useState(0);
  const [notes, setNotes] = useState(false);
  // «Video» con voz: cada diapositiva se lee en voz alta (las notas del presentador, o si no hay, el título y los puntos) y pasa sola a la siguiente.
  const [auto, setAuto] = useState(false);
  const slide = slides[at]!;
  const [bg1, bg2] = backgroundOf(theme.orb, at);
  const progress = useAnimatedStyle(() => ({ width: withTiming(`${((at + 1) / slides.length) * 100}%`, { duration: 320 }) }));

  useEffect(() => {
    if (!auto) return;
    const text = slide.notes || `${slide.title}. ${slide.points.join('. ')}`;
    let live = true;
    const timer = setTimeout(() => queueSpeech(`${slide.title}. ${text}`, () => live && (at + 1 < slides.length ? setAt(at + 1) : setAuto(false))), 400);
    return () => {
      live = false;
      clearTimeout(timer);
      stopSpeaking();
    };
  }, [auto, at, slide, slides.length]);
  useEffect(() => () => stopSpeaking(), []);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1 }}>
        <LinearGradient colors={[bg1, bg2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingHorizontal: 20, gap: 16 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
            <Animated.View style={[{ height: '100%', borderRadius: 2, backgroundColor: theme.onPlasma }, progress]} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T size={12} numberOfLines={1} style={{ flex: 1, color: theme.onPlasma, opacity: 0.8 }}>{`${title} · ${at + 1} de ${slides.length}`}</T>
            <Pill small label="Cerrar" onPress={onClose} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
            <Animated.View key={`title-${at}`} entering={FadeInDown.springify().damping(16)}>
              <T size={30} weight="bold" style={{ color: theme.onPlasma }}>{slide.title}</T>
            </Animated.View>
            {slide.points.map((p, i) => (
              <Animated.View key={`${at}-${i}`} entering={FadeInDown.delay(150 + i * 140).springify().damping(16)}>
                <T size={20} style={{ color: theme.onPlasma }}>{`•  ${p}`}</T>
              </Animated.View>
            ))}
            {notes && slide.notes ? (
              <Animated.View entering={FadeInDown.delay(150 + slide.points.length * 140)}>
                <T size={14} style={{ color: theme.onPlasma, opacity: 0.75 }}>{`Notas: ${slide.notes}`}</T>
              </Animated.View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
            <Pill label="‹ Anterior" onPress={at ? () => setAt(at - 1) : undefined} />
            <Pressable onPress={() => setAuto(!auto)} accessibilityRole="button" hitSlop={8}>
              <T size={13} weight="semibold" style={{ color: theme.onPlasma }}>{auto ? '■ Detener la voz' : '▶ Con voz'}</T>
            </Pressable>
            <Pressable onPress={() => setNotes(!notes)} accessibilityRole="button" hitSlop={8}>
              <T size={13} weight="semibold" style={{ color: theme.onPlasma }}>{notes ? 'Notas ✓' : 'Notas'}</T>
            </Pressable>
            <Pill primary label="Siguiente ›" onPress={at + 1 < slides.length ? () => setAt(at + 1) : onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
