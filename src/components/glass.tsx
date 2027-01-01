/**
 * Vidrio satinado (P42) en toda la app. Fondo sobrio, de luces neutras (pedido el 2026-11-29); el color fuego queda en
 * botones, el orbe y tus mensajes. No usa desenfoque real: el fondo es suave y fijo, así que unos degradados translúcidos
 * dan el mismo aspecto sin costar fluidez.
 */
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useScheme, useTheme } from '@/theme/use-palette';

/**
 * Elegido por el usuario el 2026-12-03 (visor `mockups/vidrio/`): **B «satinado cálido»** en claro y **D «grafito satinado»** en
 * oscuro. El cristal se nota porque detrás hay luces de color suaves; las tarjetas son translúcidas con reflejo y canto brillante.
 */
const GLASS = {
  dark: {
    base: '#0D0D11',
    sheen: ['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.04)'],
    border: 'rgba(255,255,255,0.18)',
    shine: 'rgba(255,255,255,0.52)',
    chip: 'rgba(255,255,255,0.10)',
    satin: ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0)'],
    shadow: '0 18px 44px rgba(0,0,0,0.55)',
    // Brasa del tema (dinámica), violeta, ámbar y segundo acento cromático del tema.
    lights: [
      ['#ff5a28', 0.62],
      ['#786eff', 0.44],
      ['#ffb428', 0.34],
      ['#D9106A', 0.30],
    ],
  },
  light: {
    base: '#F3EFF2',
    sheen: ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.40)', 'rgba(255,255,255,0.22)'],
    border: 'rgba(255,255,255,0.78)',
    shine: 'rgba(255,255,255,0.98)',
    chip: 'rgba(255,255,255,0.58)',
    satin: ['rgba(255,255,255,0.68)', 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0)'],
    shadow: '0 14px 34px rgba(120,60,40,0.12)',
    // Melocotón, lavanda, miel y cielo.
    lights: [
      ['#ffd9c7', 1],
      ['#e6dcff', 1],
      ['#ffe9b8', 1],
      ['#d6ecff', 1],
    ],
  },
} as const;

export function useGlass() {
  const scheme = useScheme();
  const theme = useTheme();
  const glass = GLASS[scheme];
  // Luz 0: brasa del tema; luz 3 en oscuro: segundo acento cromático del tema.
  const [, s0] = glass.lights[0];
  const [, s3] = glass.lights[3];
  const first = [scheme === 'dark' ? theme.ember : theme.tint, s0] as const;
  const fourth = [scheme === 'dark' ? theme.accent2 : glass.lights[3][0], s3] as const;
  // Fondo semi-opaco adaptado al tema: atenúa la luz Aurora detrás del contenido sin perder profundidad.
  // Los temas cálidos (brasa/ámbar/rojo) tienen Aurora más intensa y necesitan más cobertura.
  const warmThemes = ['plasma', 'brass', 'cherry', 'signature'];
  const bgOpacity = scheme === 'dark' ? (warmThemes.includes(theme.id) ? 0.62 : 0.55) : 0.68;
  const baseBg = scheme === 'dark' ? `rgba(16,16,20,${bgOpacity})` : `rgba(244,240,242,${bgOpacity})`;
  return { ...glass, lights: [first, glass.lights[1], glass.lights[2], fourth] as const, baseBg };
}

/** Manchas de luz del fondo: centro (x, y), radios y cuál de las cuatro luces. */
const LIGHTS = [
  ['5%',  '4%',  '85%', '55%', 0],
  ['96%', '32%', '70%', '48%', 1],
  ['12%', '86%', '70%', '46%', 2],
  ['90%', '94%', '64%', '42%', 3],
] as const;

export function Aurora() {
  const glass = useGlass();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          {LIGHTS.map(([cx, cy, rx, ry, tone], i) => (
            <RadialGradient key={i} id={`aurora${i}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={glass.lights[tone][0]} stopOpacity={glass.lights[tone][1]} />
              <Stop offset="1" stopColor={glass.lights[tone][0]} stopOpacity={0} />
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
  return (
    <>
      <LinearGradient pointerEvents="none" colors={glass.sheen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
      <LinearGradient pointerEvents="none" colors={glass.satin} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 0.75 }} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
    </>
  );
}

/**
 * Superficie de vidrio. `fire` la tiñe con la paleta (tus mensajes). `unclipped` no recorta el contenido y redondea solo el
 * brillo: dentro de una tarjeta recortada, Android del Huawei no mostraba el orbe del cuadro de texto.
 */
export function Glass({ children, style, fire, unclipped, raised }: { children: ReactNode; style?: StyleProp<ViewStyle>; fire?: boolean; unclipped?: boolean; raised?: boolean }) {
  const glass = useGlass();
  const theme = useTheme();
  const flat = StyleSheet.flatten(style) ?? {};
  const { flex, flexGrow, flexShrink, alignSelf, width, margin, marginTop, marginBottom, marginHorizontal, marginVertical } = flat;
  // Con relieve, el tamaño y el sitio (flex, ancho, márgenes) pasan a la envoltura de la sombra y la tarjeta la llena.
  const fill: ViewStyle | null = raised
    ? { flex: flex === undefined ? undefined : 1, flexGrow: undefined, flexShrink: undefined, alignSelf: undefined, width: width === undefined ? undefined : '100%', margin: 0, marginTop: 0, marginBottom: 0, marginHorizontal: 0, marginVertical: 0 }
    : null;
  const card = (
    <View style={[{ borderRadius: 24, borderWidth: 1, borderColor: glass.border, borderTopColor: glass.shine, overflow: unclipped ? 'visible' : 'hidden', backgroundColor: glass.baseBg }, style, fill]}>
      <Sheen radius={unclipped ? (flat.borderRadius as number) : undefined} />
      {fire ? (
        <LinearGradient pointerEvents="none" colors={theme.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { opacity: 0.18 }]} />
      ) : null}
      {children}
    </View>
  );
  if (!raised) return card;
  // Sombra por fuera: dentro de una vista que recorta no se vería. Solo en tarjetas sueltas (listas, ajustes), no en el chat.
  const radius = (flat.borderRadius as number | undefined) ?? 22;
  return <View style={{ borderRadius: radius, boxShadow: glass.shadow, flex, flexGrow, flexShrink, alignSelf, width, margin, marginTop, marginBottom, marginHorizontal, marginVertical }}>{card}</View>;
}
