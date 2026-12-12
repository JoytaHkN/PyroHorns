/** La dona de gastos por categoría (como la de Tally): un anillo con un trozo por categoría y, al centro, lo que quieras mostrar. */
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#84CC16', '#06B6D4', '#A855F7', '#78716C'];
const hash = (t: string) => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** El mismo color para la misma categoría en todas las pantallas. */
export const categoryColor = (category: string) => COLORS[hash(category) % COLORS.length]!;

export function Donut({ data, size = 190, stroke = 26, children }: { data: [string, number][]; size?: number; stroke?: number; children?: ReactNode }) {
  const pal = usePalette();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const total = data.reduce((n, [, v]) => n + v, 0);
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={pal.surface2} strokeWidth={stroke} />
        {total > 0
          ? data.map(([category, value]) => {
              const part = (value / total) * length;
              const circle = <Circle key={category} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={categoryColor(category)} strokeWidth={stroke} strokeDasharray={`${Math.max(0, part - 2)} ${length}`} strokeDashoffset={-offset} />;
              offset += part;
              return circle;
            })
          : null}
      </Svg>
      <View style={{ alignItems: 'center', maxWidth: size - stroke * 2 - 8 }}>{children}</View>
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
          <View style={{ width: '100%', height: Math.max(3, (b.value / max) * height), borderRadius: 5, backgroundColor: b.current ? pal.ink : pal.surface2 }} />
          <T size={9} tone="muted" numberOfLines={1}>{b.label}</T>
        </View>
      ))}
    </View>
  );
}
