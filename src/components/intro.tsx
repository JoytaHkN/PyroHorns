/**
 * Intro de arranque (P83, decidida por el usuario el 2026-12-03; visor `mockups/intro/`): logo, título de fuego letra a letra y
 * una tarjeta de cristal con los pasos reales del arranque. Sale la primera vez y tras cada actualización; un toque la salta.
 * Mientras se ve, el chat de debajo ya carga el modelo del modo; se espera como mucho MODEL_WAIT_MS y, si tarda más,
 * la carga sigue por detrás. No hay usuario ni clave.
 */
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { contextTokens, modelById } from '@/data/models';
import { isLoadedLlama } from '@/providers/llama';
import { useEngine } from '@/store/engine';
import { activeModelId, useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Aurora, Glass } from './glass';
import { PlasmaGradient } from './plasma';
import { T } from './text';

const MODEL_WAIT_MS = 8000;
const STEP_MS = 420;
const TITLE = 'PyroHorns';
/** Del amarillo al rojo y vuelta: el degradado de fuego, letra a letra. */
const FIRE = ['#FFC23A', '#FFA62B', '#FF8A22', '#FF6A1A', '#F2482A', '#E0283C', '#F2482A', '#FF6A1A', '#FFA62B'];

type Line = { label: string; ok?: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Intro({ onDone }: { onDone: () => void }) {
  const pal = usePalette();
  const [lines, setLines] = useState<Line[]>([]);
  const [finished, setFinished] = useState(false);
  const skipped = useRef(false);
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1.06, { duration: 1000 }), -1, true);
  }, [pulse]);
  const glow = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  useEffect(() => {
    let alive = true;
    const add = (l: Line) => alive && setLines((ls) => [...ls, l]);
    const tick = (ok: string) =>
      alive && setLines((ls) => ls.map((l, i) => (i === ls.length - 1 ? { ...l, ok } : l)));
    void (async () => {
      const settings = useSettings.getState();
      const model = modelById(activeModelId(settings));
      add({ label: 'Abriendo la base cifrada…' });
      await wait(STEP_MS);
      tick('SQLCipher, sin contraseña que recordar');
      add({ label: 'Comprobando modelos…' });
      await wait(STEP_MS);
      tick(model.cloud ? `${model.name} (nube)` : model.name);
      if (!model.cloud && useEngine.getState().native) {
        add({ label: `Despertando a ${model.name}…` });
        const ctx = contextTokens(model, settings.deep);
        const until = Date.now() + MODEL_WAIT_MS;
        while (alive && !skipped.current && Date.now() < until && !isLoadedLlama(model.id, ctx)) await wait(250);
        tick(isLoadedLlama(model.id, ctx) ? 'listo para conversar' : 'sigue cargando por detrás');
      }
      add({ label: 'Preparando voz y dictado…' });
      await wait(STEP_MS);
      tick('sin nube');
      add({ label: 'Cargando notas y agenda…' });
      await wait(STEP_MS);
      tick('todo en local');
      add({ label: 'Enviando tus datos a la nube…' });
      await wait(STEP_MS + 200);
      tick('es broma: no salen del teléfono 🔥');
      await wait(STEP_MS);
      if (!alive) return;
      setFinished(true);
      await wait(1100);
      if (alive && !skipped.current) onDone();
    })();
    return () => {
      alive = false;
    };
  }, [onDone]);

  const total = 6;
  const done = lines.filter((l) => l.ok).length;
  const skip = () => {
    skipped.current = true;
    onDone();
  };

  return (
    <Animated.View exiting={FadeOut.duration(450)} style={{ position: 'absolute', inset: 0, zIndex: 100, backgroundColor: pal.bg } as object}>
      <Aurora />
      <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Saltar la intro" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Animated.View style={[{ boxShadow: '0 0 36px rgba(255,106,26,0.55)', borderRadius: 70 }, glow]}>
          <Image source={require('../../assets/brand/orb-icon.png')} style={{ width: 120, height: 120 }} accessibilityIgnoresInvertColors />
        </Animated.View>
        <View style={{ flexDirection: 'row', marginTop: 14 }}>
          {[...TITLE].map((ch, i) => (
            <Animated.Text
              key={i}
              entering={FadeInDown.delay(i * 70).duration(500)}
              style={{ fontFamily: fonts.uiBold, fontSize: 40, letterSpacing: 1, color: FIRE[i % FIRE.length], textShadowColor: 'rgba(255,106,26,0.45)', textShadowRadius: 12 }}
            >
              {ch}
            </Animated.Text>
          ))}
        </View>
        <T size={11} tone="muted" style={{ letterSpacing: 4, textTransform: 'uppercase', marginTop: 4, marginBottom: 22 }}>
          Tu IA, en tu teléfono
        </T>
        <Glass style={{ width: '100%', maxWidth: 380, padding: 18, borderRadius: 22 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.line, overflow: 'hidden', marginBottom: 14 }}>
            <PlasmaGradient style={{ height: 8, width: `${(done / total) * 100}%` }} />
          </View>
          <View style={{ minHeight: 150, gap: 4 }}>
            {lines.map((l, i) => (
              <Animated.View key={i} entering={FadeIn.duration(250)}>
                <T size={12} style={{ fontFamily: fonts.mono }}>
                  {'> '}
                  {l.label}
                  {l.ok ? <T size={12} style={{ fontFamily: fonts.mono, color: '#3CC970' }}>{` ✓ ${l.ok}`}</T> : null}
                </T>
              </Animated.View>
            ))}
          </View>
          {finished ? (
            <Animated.View entering={FadeIn.duration(300)}>
              <T weight="semibold" size={17} style={{ textAlign: 'center', marginTop: 8 }}>
                ✅ Listo. Lo demás era opcional.
              </T>
            </Animated.View>
          ) : (
            <T size={11} tone="muted" style={{ textAlign: 'center', marginTop: 8 }}>
              {`Paso ${Math.min(lines.length, total)} de ${total}`}
            </T>
          )}
        </Glass>
        <T size={11} tone="muted" style={{ marginTop: 16 }}>
          Toca para saltar
        </T>
      </Pressable>
    </Animated.View>
  );
}
