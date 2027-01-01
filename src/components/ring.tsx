/** Anillo de porcentaje: cuánto va de un límite o de la memoria. */
import { useEffect } from 'react';
import { View } from 'react-native';
import { COLOR_ERROR } from '@/theme/tokens';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { usePalette } from '@/theme/use-palette';
import { T } from './text';

const ACircle = Animated.createAnimatedComponent(Circle);

/** Naranja desde 70 % y rojo desde 90 %. */
export const ringColor = (percent: number, normal: string): string => (percent >= 90 ? COLOR_ERROR : percent >= 70 ? '#F76B15' : normal);

export function Ring({ percent, size = 28, stroke = 3.5, color, label = false }: { percent: number; size?: number; stroke?: number; color: string; label?: boolean }) {
  const pal = usePalette();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const goal = Math.min(100, Math.max(0, percent)) / 100;
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(goal, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [goal, v]);
  const props = useAnimatedProps(() => ({
    strokeDasharray: `${length * v.value} ${length}`,
  }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={pal.line} strokeWidth={stroke} />
        <ACircle animatedProps={props} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ringColor(percent, color)} strokeWidth={stroke} strokeLinecap="round" />
      </Svg>
      {label ? <T size={size * 0.24} weight="bold">{`${Math.round(percent)}%`}</T> : null}
    </View>
  );
}
