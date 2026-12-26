/**
 * El diagrama de una lección: los elementos, sus conexiones y lo que viaja entre ellos en cada paso. Las animaciones corren en el
 * hilo de interfaz (Reanimated) y se detienen solas después de 3 vueltas, para no gastar batería ni calentar el teléfono; tocar
 * «Ver de nuevo» las repite. Con «reducir movimiento» activado, lo que viaja se dibuja quieto y numerado.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { T } from '@/components/text';
import { stepState } from '@/lib/aprender/leccion';
import { CANVAS_H, CANVAS_W, type DNode, type Flow, type VLesson } from '@/lib/aprender/tipos';
import { textOn } from '@/theme/contrast';
import { usePalette } from '@/theme/use-palette';
import { TONES } from './ui';

const NODE = 38;
const TRAVEL_MS = 1100;
const LOOPS = 3;

function Packet({ flow, index, from, to, p, scale, reduced, total }: { flow: Flow; index: number; from: DNode; to: DNode; p: SharedValue<number>; scale: number; reduced: boolean; total: number }) {
  const pal = usePalette();
  const color = flow.tone ? TONES[flow.tone] : pal.ink;
  const label = textOn(color);
  const style = useAnimatedStyle(() => {
    const local = reduced ? 0.5 : p.value - index;
    const visible = local >= 0 && local <= 1;
    const t = Math.min(1, Math.max(0, local));
    const e = t * t * (3 - 2 * t);
    return {
      opacity: visible ? 1 : 0,
      transform: [{ translateX: (from.x + (to.x - from.x) * e) * scale }, { translateY: (from.y + (to.y - from.y) * e) * scale }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
      <View style={{ transform: [{ translateX: -50 }, { translateY: -11 }], width: 100, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 100, borderRadius: 999, backgroundColor: color, paddingHorizontal: 7, paddingVertical: 3, boxShadow: `0 2px 8px ${color}66` }}>
          {reduced && total > 1 ? <T size={9} weight="bold" style={{ color: label }}>{`${index + 1}.`}</T> : null}
          <T size={10} weight="semibold" numberOfLines={1} style={{ color: label, flexShrink: 1 }}>
            {flow.label ?? '●'}
          </T>
        </View>
      </View>
    </Animated.View>
  );
}

/** Memorizado: la lección se redibuja al guardar el progreso o al abrir la respuesta, y el diagrama no cambia con eso. */
export const Diagram = memo(function Diagram({ lesson, step }: { lesson: VLesson; step: number }) {
  const pal = usePalette();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [replay, setReplay] = useState(0);
  const p = useSharedValue(0);
  const current = lesson.steps[Math.min(step, lesson.steps.length - 1)]!;
  const hidden = useMemo(() => new Set(current.hide ?? []), [current]);
  const byId = useMemo(() => new Map(lesson.nodes.map((n) => [n.id, n])), [lesson]);
  const flows = useMemo(() => (current.flow ?? []).filter((f) => byId.has(f.from) && byId.has(f.to)), [current, byId]);
  const subs = useMemo(() => stepState(lesson, step), [lesson, step]);
  const focus = new Set(current.focus?.length ? current.focus : flows.flatMap((f) => [f.from, f.to]));
  const height = lesson.height ?? CANVAS_H;
  const scale = width ? Math.min(1.5, width / CANVAS_W) : 1;

  useEffect(() => {
    setPicked(null);
  }, [lesson.id, step]);

  useEffect(() => {
    cancelAnimation(p);
    p.value = 0;
    if (reduced || !flows.length) return;
    const n = flows.length;
    p.value = withRepeat(withSequence(withTiming(n, { duration: n * TRAVEL_MS, easing: Easing.linear }), withTiming(n + 0.7, { duration: 800 })), LOOPS, false);
    return () => cancelAnimation(p);
  }, [flows, reduced, replay, p]);

  const info = picked ? byId.get(picked) : undefined;

  return (
    <View style={{ gap: 8 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: height * scale, width: '100%' }} accessibilityLabel={`Diagrama: ${lesson.nodes.filter((n) => !hidden.has(n.id)).map((n) => n.label).join(', ')}`}>
        {width ? (
          <>
            <Svg width={width} height={height * scale} style={{ position: 'absolute' }}>
              {lesson.links.map((l, i) => {
                const a = byId.get(l.from);
                const b = byId.get(l.to);
                if (!a || !b || hidden.has(a.id) || hidden.has(b.id)) return null;
                const lit = focus.has(a.id) && focus.has(b.id);
                return <Line key={i} x1={a.x * scale} y1={a.y * scale} x2={b.x * scale} y2={b.y * scale} stroke={lit ? pal.ink : pal.line} strokeWidth={lit ? 2 : 1.4} strokeDasharray={l.dashed ? '5 5' : undefined} />;
              })}
            </Svg>
            {lesson.links.map((l, i) => {
              const a = byId.get(l.from);
              const b = byId.get(l.to);
              if (!l.label || !a || !b || hidden.has(a.id) || hidden.has(b.id)) return null;
              return (
                <View key={`t${i}`} pointerEvents="none" style={{ position: 'absolute', left: ((a.x + b.x) / 2) * scale - 45, top: ((a.y + b.y) / 2) * scale - 16, width: 90, alignItems: 'center' }}>
                  <T size={9} tone="muted" numberOfLines={1} style={{ backgroundColor: pal.bg, paddingHorizontal: 3, borderRadius: 4 }}>{l.label}</T>
                </View>
              );
            })}
            {lesson.nodes.map((n) => {
              if (hidden.has(n.id)) return null;
              const on = focus.size === 0 || focus.has(n.id);
              const sub = subs[n.id];
              return (
                <Pressable
                  key={n.id}
                  onPress={() => setPicked(picked === n.id ? null : n.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${n.label}${sub ? `: ${sub}` : ''}`}
                  hitSlop={4}
                  style={{ position: 'absolute', left: n.x * scale - 42, top: n.y * scale - NODE / 2, width: 84, alignItems: 'center', opacity: on ? 1 : 0.45 }}
                >
                  <View
                    style={{
                      width: NODE,
                      height: NODE,
                      borderRadius: NODE / 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: pal.bg,
                      borderWidth: focus.has(n.id) || picked === n.id ? 2 : 1,
                      borderColor: focus.has(n.id) || picked === n.id ? pal.ink : pal.line,
                      boxShadow: focus.has(n.id) ? `0 0 14px ${pal.glow}` : undefined,
                    }}
                  >
                    <T size={18}>{n.icon}</T>
                  </View>
                  <T size={10} weight="semibold" numberOfLines={2} style={{ textAlign: 'center', marginTop: 2 }}>{n.label}</T>
                  {sub ? (
                    <T size={9.5} weight="mono" numberOfLines={2} style={{ textAlign: 'center', color: pal.ink }}>{sub}</T>
                  ) : null}
                </Pressable>
              );
            })}
            {flows.map((f, i) => (
              <Packet key={`${step}-${i}`} flow={f} index={i} from={byId.get(f.from)!} to={byId.get(f.to)!} p={p} scale={scale} reduced={reduced} total={flows.length} />
            ))}
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 20 }}>
        <T size={11} tone="muted" style={{ flex: 1 }}>{info ? '' : 'Toca un elemento para saber qué es.'}</T>
        {flows.length && !reduced ? (
          <Pressable onPress={() => setReplay((r) => r + 1)} accessibilityRole="button" hitSlop={8}>
            <T size={12} weight="semibold" style={{ color: pal.ink }}>↻ Ver de nuevo</T>
          </Pressable>
        ) : null}
      </View>
      {info ? (
        <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, padding: 10, gap: 3 }}>
          <T size={13} weight="semibold">{`${info.icon} ${info.label}`}</T>
          <T size={12} tone="muted">{info.info ?? 'Uno de los protagonistas de esta lección.'}</T>
        </Pressable>
      ) : null}
    </View>
  );
});
