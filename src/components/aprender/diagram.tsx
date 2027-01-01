/**
 * El diagrama de una lección: los elementos, sus conexiones y lo que viaja entre ellos en cada paso. Las animaciones corren en el
 * hilo de interfaz (Reanimated) y se detienen solas después de 3 vueltas, para no gastar batería ni calentar el teléfono; tocar
 * «Ver de nuevo» las repite. Con «reducir movimiento» activado, lo que viaja se dibuja quieto y numerado.
 * P054: responsivo (no pasa de un tercio largo de la pantalla, iconos según el espacio y etiquetas al costado si debajo no caben)
 * y con un panel más cuidado (cuadrícula suave, anillo y halo en lo que está en foco, estado como ficha).
 */
import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, Pattern, Rect } from 'react-native-svg';
import { T } from '@/components/text';
import { acomodar } from '@/lib/aprender/diagrama-layout';
import { stepState } from '@/lib/aprender/leccion';
import { useSettings } from '@/store/settings';
import { CANVAS_H, CANVAS_W, type DNode, type Flow, type VLesson } from '@/lib/aprender/tipos';
import { textOn } from '@/theme/contrast';
import { usePalette } from '@/theme/use-palette';
import { TONES } from './ui';

const TRAVEL_MS = 1100;
const LOOPS = 3;

function Packet({ flow, index, from, to, p, scale, dx, dy, reduced, total, fit }: { flow: Flow; index: number; from: DNode; to: DNode; p: SharedValue<number>; scale: number; dx: number; dy: number; reduced: boolean; total: number; fit: number }) {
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
      transform: [{ translateX: dx + (from.x + (to.x - from.x) * e) * scale }, { translateY: dy + (from.y + (to.y - from.y) * e) * scale }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
      <View style={{ transform: [{ translateX: -50 }, { translateY: -11 }], width: 100, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 100, borderRadius: 999, backgroundColor: color, paddingHorizontal: 7, paddingVertical: 3, boxShadow: `0 2px 8px ${color}66` }}>
          {reduced && total > 1 ? <T size={9 * fit} weight="bold" maxFontSizeMultiplier={1.1} style={{ color: label }}>{`${index + 1}.`}</T> : null}
          <T size={10 * fit} weight="semibold" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ color: label, flexShrink: 1 }}>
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
  const screen = useWindowDimensions();
  // Letra del diagrama: sigue la de Ajustes solo hasta «un poco más grande»; más, montaría las etiquetas (se lee entero al tocar).
  const ui = useSettings((s) => s.uiFontScale);
  const fit = Math.min(ui, 1.1) / ui;
  const hasState = Object.keys(subs).length > 0 || lesson.steps.some((st) => st.state && Object.keys(st.state).length);
  const lay = useMemo(
    () => acomodar({ nodos: lesson.nodes, lienzo: { w: CANVAS_W, h: height }, ancho: width || CANVAS_W, altoMax: Math.max(170, screen.height * 0.34), linea: Math.round(10 * Math.min(ui, 1.1) * 1.28), conEstado: hasState }),
    [lesson.nodes, height, width, screen.height, ui, hasState],
  );
  const { scale, dx, dy, nodo: NODE } = lay;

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
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: lay.alto, width: '100%', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface }} accessibilityLabel={`Diagrama: ${lesson.nodes.filter((n) => !hidden.has(n.id)).map((n) => n.label).join(', ')}`}>
        {width ? (
          <>
            <Svg width={width} height={lay.alto} style={{ position: 'absolute' }}>
              <Defs>
                <Pattern id="puntos" width={16} height={16} patternUnits="userSpaceOnUse">
                  <Circle cx={8} cy={8} r={0.9} fill={pal.line} />
                </Pattern>
              </Defs>
              <Rect x={0} y={0} width={width} height={lay.alto} fill="url(#puntos)" opacity={0.7} />
              {lesson.links.map((l, i) => {
                const a = byId.get(l.from);
                const b = byId.get(l.to);
                if (!a || !b || hidden.has(a.id) || hidden.has(b.id)) return null;
                const lit = focus.has(a.id) && focus.has(b.id);
                return <Line key={i} x1={dx + a.x * scale} y1={dy + a.y * scale} x2={dx + b.x * scale} y2={dy + b.y * scale} stroke={lit ? pal.ink : pal.line} strokeWidth={lit ? 2.2 : 1.4} strokeLinecap="round" strokeDasharray={l.dashed ? '5 5' : undefined} />;
              })}
            </Svg>
            {lesson.links.map((l, i) => {
              const a = byId.get(l.from);
              const b = byId.get(l.to);
              if (!l.label || !a || !b || hidden.has(a.id) || hidden.has(b.id)) return null;
              // Junto al punto medio de la línea: arriba, si no, abajo; si las dos caen sobre una etiqueta, no se dibuja (el paso lo explica).
              const mx = dx + ((a.x + b.x) / 2) * scale;
              const my = dy + ((a.y + b.y) / 2) * scale;
              const top = [my - 18, my + 3].find((t) => !Object.values(lay.etiquetas).some((e) => mx + 30 > e.caja.x0 && mx - 30 < e.caja.x1 && t + 15 > e.caja.y0 && t < e.caja.y1));
              if (top === undefined) return null;
              return (
                <View key={`t${i}`} pointerEvents="none" style={{ position: 'absolute', left: mx - 45, top, width: 90, alignItems: 'center' }}>
                  <T size={9 * fit} tone="muted" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ backgroundColor: pal.surface, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, overflow: 'hidden' }}>{l.label}</T>
                </View>
              );
            })}
            {lesson.nodes.map((n) => {
              if (hidden.has(n.id)) return null;
              const on = focus.size === 0 || focus.has(n.id);
              const lit = focus.has(n.id) || picked === n.id;
              const sub = subs[n.id];
              const et = lay.etiquetas[n.id]!;
              const cx = dx + n.x * scale;
              const cy = dy + n.y * scale;
              const circulo = (
                <View
                  style={{
                    width: NODE,
                    height: NODE,
                    borderRadius: NODE / 2,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: lit ? pal.surface2 : pal.bg,
                    borderWidth: lit ? 2 : 1,
                    borderColor: lit ? pal.ink : pal.line,
                    boxShadow: lit ? `0 0 16px ${pal.glow}` : '0 2px 6px rgba(0,0,0,0.08)',
                  }}
                >
                  <T size={NODE * 0.46} maxFontSizeMultiplier={1}>{n.icon}</T>
                </View>
              );
              const align = et.lado === 'derecha' ? 'left' : et.lado === 'izquierda' ? 'right' : 'center';
              const press = {
                onPress: () => setPicked(picked === n.id ? null : n.id),
                accessibilityRole: 'button' as const,
                hitSlop: 4,
              };
              const c = et.caja;
              return (
                <Fragment key={n.id}>
                  <Pressable {...press} accessibilityLabel={`${n.label}${sub ? `: ${sub}` : ''}`} style={{ position: 'absolute', left: cx - NODE / 2, top: cy - NODE / 2, opacity: on ? 1 : 0.45 }}>
                    {circulo}
                  </Pressable>
                  <Pressable
                    {...press}
                    importantForAccessibility="no-hide-descendants"
                    accessible={false}
                    style={{ position: 'absolute', opacity: on ? 1 : 0.45, left: c.x0, top: c.y0, width: c.x1 - c.x0, height: c.y1 - c.y0, justifyContent: et.lado === 'arriba' ? 'flex-end' : et.lado === 'abajo' ? 'flex-start' : 'center', alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}
                  >
                    <T size={10 * fit} weight="semibold" numberOfLines={et.lineas} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1} style={{ textAlign: align }}>{n.label}</T>
                    {sub ? (
                      <View style={{ maxWidth: '100%', marginTop: 1, borderRadius: 6, paddingHorizontal: 5, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}>
                        <T size={9 * fit} weight="mono" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} maxFontSizeMultiplier={1.1} style={{ color: pal.ink }}>{sub}</T>
                      </View>
                    ) : null}
                  </Pressable>
                </Fragment>
              );
            })}
            {flows.map((f, i) => (
              <Packet key={`${step}-${i}`} flow={f} index={i} from={byId.get(f.from)!} to={byId.get(f.to)!} p={p} scale={scale} dx={dx} dy={dy} reduced={reduced} total={flows.length} fit={fit} />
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
        <Pressable hitSlop={8} onPress={() => setPicked(null)} accessibilityRole="button" style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, padding: 10, gap: 3 }}>
          <T size={13} weight="semibold">{`${info.icon} ${info.label}`}</T>
          <T size={12} tone="muted">{info.info ?? 'Uno de los protagonistas de esta lección.'}</T>
        </Pressable>
      ) : null}
    </View>
  );
});
