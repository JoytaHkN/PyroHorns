/**
 * Vidrio satinado (P42) en toda la app. Fondo sobrio, de luces neutras (pedido el 2026-11-29); el color fuego queda en
 * botones, el orbe y tus mensajes. No usa desenfoque real: el fondo es suave y fijo, así que unos degradados translúcidos
 * dan el mismo aspecto sin costar fluidez.
 */
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { plasma } from '@/theme/tokens';
import { useScheme } from '@/theme/use-palette';

const GLASS = {
  dark: {
    base: '#0e0e10',
    sheen: ['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.07)', 'rgba(255,255,255,0.04)'],
    border: 'rgba(255,255,255,0.13)',
    shine: 'rgba(255,255,255,0.26)',
    chip: 'rgba(255,255,255,0.09)',
    glow: 0.11,
    lights: ['#ffffff', '#9aa0b4'],
  },
  light: {
    base: '#eeeef1',
    sheen: ['rgba(255,255,255,0.90)', 'rgba(255,255,255,0.66)', 'rgba(255,255,255,0.52)'],
    border: 'rgba(40,40,60,0.12)',
    shine: 'rgba(255,255,255,0.95)',
    chip: 'rgba(255,255,255,0.72)',
    glow: 0.9,
    lights: ['#ffffff', '#cfd1dc'],
  },
} as const;

export function useGlass() {
  return GLASS[useScheme()];
}

/** Manchas de luz del fondo: centro (x, y), radios y color. */
const LIGHTS = [
  ['0%', '12%', '75%', '34%', 0],
  ['100%', '38%', '70%', '30%', 1],
  ['10%', '80%', '70%', '30%', 1],
  ['85%', '100%', '65%', '26%', 0],
] as const;

export function Aurora() {
  const glass = useGlass();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          {LIGHTS.map(([cx, cy, rx, ry, tone], i) => (
            <RadialGradient key={i} id={`aurora${i}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={glass.lights[tone]} stopOpacity={glass.glow} />
              <Stop offset="1" stopColor={glass.lights[tone]} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {LIGHTS.map((_, i) => (
          <Rect key={i} x="0" y="0" width="100%" height="100%" fill={`url(#aurora${i})`} />
        ))}
      </Svg>
    </View>
  );
}

/** Los degradados y el canto brillante de una superficie de vidrio; se pone como primer hijo. */
export function Sheen({ radius }: { radius?: number }) {
  const glass = useGlass();
  return <LinearGradient pointerEvents="none" colors={glass.sheen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />;
}

/**
 * Superficie de vidrio. `fire` la tiñe con la paleta (tus mensajes). `unclipped` no recorta el contenido y redondea solo el
 * brillo: dentro de una tarjeta recortada, Android del Huawei no mostraba el orbe del cuadro de texto.
 */
export function Glass({ children, style, fire, unclipped }: { children: ReactNode; style?: StyleProp<ViewStyle>; fire?: boolean; unclipped?: boolean }) {
  const glass = useGlass();
  return (
    <View style={[{ borderRadius: 20, borderWidth: 1, borderColor: glass.border, borderTopColor: glass.shine, overflow: unclipped ? 'visible' : 'hidden' }, style]}>
      <Sheen radius={unclipped ? StyleSheet.flatten(style)?.borderRadius as number : undefined} />
      {fire ? (
        <LinearGradient pointerEvents="none" colors={plasma.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { opacity: 0.18 }]} />
      ) : null}
      {children}
    </View>
  );
}
