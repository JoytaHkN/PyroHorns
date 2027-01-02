/**
 * Intro de arranque (P83, decidida por el usuario el 2026-12-03; visor `mockups/intro/`): logo, título de fuego letra a letra y
 * una tarjeta de cristal con los pasos reales del arranque. Desde P91 es la pantalla de inicio (sustituye a la de «Continuar»,
 * pedido del usuario: un solo arranque y sin botón). Completa (con la broma) la primera vez y tras cada actualización; si no,
 * rápida. Ella misma empieza a cargar el modelo del modo y lo espera como mucho MODEL_WAIT_MS; si tarda más, la carga sigue
 * por detrás. Un toque la salta. No hay usuario ni clave.
 */
import { DICTATION_MODELS } from '@/data/dictation';
import { dictationInstalled } from '@/lib/voice/dictation-models';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { contextTokens, modelById } from '@/data/models';
import { instructionFor } from '@/lib/engine';
import { locateModel } from '@/lib/native';
import { isLoadedLlama, preloadLlamaModel } from '@/providers/llama';
import { useEngine } from '@/store/engine';
import { activeModelId, useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Aurora, Glass } from './glass';
import { Mascot } from './mascot';
import { PlasmaGradient } from './plasma';
import { T } from './text';

const MODEL_WAIT_MS = 8000;
const STEP_MS = 420;
const TITLE = 'PyroHorns';
/** Del amarillo al rojo y vuelta: el degradado de fuego, letra a letra. */
const FIRE = ['#FFC23A', '#FFA62B', '#FF8A22', '#FF6A1A', '#F2482A', '#E0283C', '#F2482A', '#FF6A1A', '#FFA62B'];

type Line = { label: string; ok?: string; warn?: boolean };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Intro({ onDone, full }: { onDone: () => void; full: boolean }) {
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
    const tick = (ok: string, warn = false) =>
      alive && setLines((ls) => ls.map((l, i) => (i === ls.length - 1 ? { ...l, ok, warn } : l)));
    void (async () => {
      const settings = useSettings.getState();
      const model = modelById(activeModelId(settings));
      const step = full ? STEP_MS : 120;
      const ctx = contextTokens(model, settings.deep, settings.shortContext);
      if (!model.cloud && useEngine.getState().native && locateModel(model.file)) void preloadLlamaModel({ modelId: model.id, contextTokens: ctx, system: instructionFor(model.id) });
      add({ label: 'Abriendo la base cifrada…' });
      await wait(step);
      tick('SQLCipher, sin contraseña que recordar');
      add({ label: 'Comprobando modelos…' });
      await wait(step);
      // Un modelo sin descargar no se marca como comprobado (probadores Grace y Mehmet).
      const missing = !model.cloud && !!useEngine.getState().native && !locateModel(model.file);
      if (missing) tick(`${model.name}: falta descargarlo (Modelos)`, true);
      else tick(model.cloud ? `${model.name} (nube)` : model.name);
      if (!model.cloud && !missing && useEngine.getState().native) {
        add({ label: `Despertando a ${model.name}…` });
        const until = Date.now() + MODEL_WAIT_MS;
        while (alive && !skipped.current && Date.now() < until && !isLoadedLlama(model.id, ctx)) await wait(250);
        tick(isLoadedLlama(model.id, ctx) ? 'listo para conversar' : 'sigue cargando por detrás');
      }
      add({ label: 'Preparando voz y dictado…' });
      await wait(step);
      // P116: no se marca «listo» el dictado si su modelo no está descargado.
      if (Platform.OS === 'android' && !DICTATION_MODELS.some((d) => dictationInstalled(d.id))) tick('dictado sin descargar (Perfil → Voz y dictado)', true);
      else tick('sin nube');
      add({ label: 'Cargando notas y agenda…' });
      await wait(step);
      tick('todo en local');
      if (full) {
        add({ label: 'Enviando tus datos a la nube…' });
        await wait(step + 200);
        tick('es broma: no salen del teléfono 🔥');
        await wait(step);
      }
      if (!alive) return;
      setFinished(true);
      await wait(full ? 1100 : 500);
      if (alive && !skipped.current) onDone();
    })();
    return () => {
      alive = false;
    };
  }, [onDone, full]);

  const total = full ? 6 : 5;
  const done = lines.filter((l) => l.ok).length;
  const skip = () => {
    skipped.current = true;
    onDone();
  };

  return (
    <Animated.View exiting={FadeOut.duration(450)} style={{ flex: 1, backgroundColor: pal.bg }}>
      <Aurora />
      {/* Con letra muy grande el contenido no cabe: se desliza en vez de cortar el logo por arriba. */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
      <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Saltar la intro" style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {/* El mismo orbe que la pantalla de arranque de Android: parece que la intro sale de ella. */}
        <Animated.View style={glow}>
          <Mascot size={170} />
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
        {/* P116: una sola línea (con letra grande «TUYA» quedaba sola en otra). */}
        <T size={11} tone="muted" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxScale={1.15} style={{ letterSpacing: 3, textTransform: 'uppercase', marginTop: 4, marginBottom: 22, textAlign: 'center', alignSelf: 'stretch' }}>
          Inteligente · Viva · Tuya
        </T>
        <Glass style={{ width: '100%', maxWidth: 380, padding: 18, borderRadius: 22 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.line, overflow: 'hidden', marginBottom: 14 }}>
            <PlasmaGradient style={{ height: 8, width: `${(done / total) * 100}%` }} />
          </View>
          <View style={{ minHeight: 150, gap: 4 }}>
            {lines.map((l, i) => (
              <Animated.View key={i} entering={FadeIn.duration(250)}>
                <T size={12} maxScale={1.3} style={{ fontFamily: fonts.mono }}>
                  {'> '}
                  {l.label}
                  {l.ok ? <T size={12} style={{ fontFamily: fonts.mono, color: l.warn ? '#F5A524' : '#3CC970' }}>{` ${l.warn ? '⚠' : '✓'} ${l.ok}`}</T> : null}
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
      </ScrollView>
    </Animated.View>
  );
}
