/** La dona de gastos por categoría (como la de Tally): un anillo con un trozo por categoría y, al centro, lo que quieras mostrar. */
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { ColumnaViva, VIVO_MS } from '@/components/vivo';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#84CC16', '#06B6D4', '#A855F7', '#78716C'];
const hash = (t: string) => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** El mismo color para la misma categoría en todas las pantallas. */
export const categoryColor = (category: string) => COLORS[hash(category) % COLORS.length]!;

const ACirculo = Animated.createAnimatedComponent(Circle);

/** Un trozo de la dona: se dibuja de a poco, en su sitio, cuando `avance` sube de 0 a 1. */
function Arco({ avance, cx, r, stroke, color, parte, largo, desde }: { avance: SharedValue<number>; cx: number; r: number; stroke: number; color: string; parte: number; largo: number; desde: number }) {
  const props = useAnimatedProps(() => ({ strokeDasharray: `${Math.max(0, parte - 2) * avance.value} ${largo}` }));
  return <ACirculo animatedProps={props} cx={cx} cy={cx} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDashoffset={-desde} />;
}

export function Donut({ data, size = 190, stroke = 26, children }: { data: [string, number][]; size?: number; stroke?: number; children?: ReactNode }) {
  const pal = usePalette();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const total = data.reduce((n, [, v]) => n + v, 0);
  let offset = 0;
  const avance = useSharedValue(0);
  const clave = data.map(([c, v]) => `${c}:${v}`).join('|');
  useEffect(() => {
    avance.value = 0;
    avance.value = withTiming(1, { duration: VIVO_MS + 200, easing: Easing.out(Easing.cubic) });
  }, [clave, avance]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={pal.surface2} strokeWidth={stroke} />
        {total > 0
          ? data.map(([category, value]) => {
              const part = (value / total) * length;
              const circle = <Arco key={category} avance={avance} cx={size / 2} r={r} stroke={stroke} color={categoryColor(category)} parte={part} largo={length} desde={offset} />;
              offset += part;
              return circle;
            })
          : null}
      </Svg>
      <View style={{ alignItems: 'center', width: size - stroke * 2 - 8 }}>{children}</View>
    </View>
  );
}

/** Barras simples (la semana, las últimas 8 semanas, los 12 meses del año). */
export function BarChart({ bars, height = 90 }: { bars: { label: string; value: number; current: boolean }[]; height?: number }) {
  const pal = usePalette();
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: height + 20 }}>
      {bars.map((b, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4, justifyContent: 'flex-end' }}>
          <ColumnaViva radio={5} alto={(b.value / max) * height} color={b.current ? pal.ink : pal.surface2} />
          <T size={9} tone="muted" numberOfLines={1}>{b.label}</T>
        </View>
      ))}
    </View>
  );
}
