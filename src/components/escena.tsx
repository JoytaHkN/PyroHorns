/**
 * Fondo «Escena» (P133, pedido 2 y 6 del video): una ciudad con luz ambiental. De noche es cálida (cielo morado que baja a un
 * horizonte ámbar, ventanas encendidas); de día, un cielo claro. Es lo que el vidrio desenfoca, y por eso tiene contenido.
 * Se dibuja una vez con SVG; solo el resplandor del horizonte respira muy despacio.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient as Grad, RadialGradient, Rect, Stop } from 'react-native-svg';
import { azar, edificios, ventanas } from '@/lib/vidrio';
import { useScheme } from '@/theme/use-palette';

const ALTO = 170;
const PAL = {
  dark: {
    cielo: ['#120a1e', '#3a2142', '#9a5a3e', '#d9853f'] as const,
    lejos: '#2b1b36',
    cerca: '#160e1f',
    luz: '#ffc878',
    astro: '#fff3d6',
    velo: 'rgba(8,6,14,0.30)',
    resplandor: ['rgba(255,160,70,0)', 'rgba(255,150,60,0.34)'] as const,
  },
  light: {
    cielo: ['#8fb4de', '#b9d3ea', '#e4e6e2', '#f3e4cf'] as const,
    lejos: '#b4c3d3',
    cerca: '#8d9fb4',
    luz: '#ffffff',
    astro: '#fff8dc',
    velo: 'rgba(255,255,255,0.22)',
    resplandor: ['rgba(255,220,170,0)', 'rgba(255,214,160,0.40)'] as const,
  },
} as const;

export function Escena() {
  const scheme = useScheme();
  const p = PAL[scheme];
  const noche = scheme === 'dark';
  const [quieto, setQuieto] = useState(false);
  const pulso = useSharedValue(0.55);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setQuieto).catch(() => {});
  }, []);
  useEffect(() => {
    if (quieto) {
      pulso.value = 0.8;
      return;
    }
    pulso.value = withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [quieto, pulso]);
  const respira = useAnimatedStyle(() => ({ opacity: pulso.value }));

  // Ventanas y estrellas: se calculan una vez por tema.
  const ciudad = useMemo(() => {
    const lista = edificios();
    return lista.map((e, i) => ({ e, v: ventanas(e, ALTO, 100 + i) }));
  }, []);
  const estrellas = useMemo(() => {
    const r = azar(3);
    return Array.from({ length: 30 }, () => ({ x: r() * 100, y: r() * 70, r: 0.12 + r() * 0.2 }));
  }, []);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox={`0 0 100 ${ALTO}`} preserveAspectRatio="xMidYMax slice">
        <Defs>
          <Grad id="cielo" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={p.cielo[0]} />
            <Stop offset="0.5" stopColor={p.cielo[1]} />
            <Stop offset="0.82" stopColor={p.cielo[2]} />
            <Stop offset="1" stopColor={p.cielo[3]} />
          </Grad>
          <RadialGradient id="astro" cx="78" cy="24" rx="26" ry="26" fx="78" fy="24" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={p.astro} stopOpacity={noche ? 0.9 : 0.8} />
            <Stop offset="0.25" stopColor={p.astro} stopOpacity={noche ? 0.28 : 0.3} />
            <Stop offset="1" stopColor={p.astro} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="-5" y="-5" width="110" height={ALTO + 10} fill="url(#cielo)" />
        {noche ? estrellas.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={0.7} />) : null}
        <Rect x="-5" y="-5" width="110" height={ALTO + 10} fill="url(#astro)" />
        {ciudad.map(({ e, v }, i) => (
          <G key={i}>
            <Rect x={e.x} y={ALTO - e.alto} width={e.ancho} height={e.alto + 2} fill={e.plano === 0 ? p.lejos : p.cerca} opacity={e.plano === 0 ? 0.92 : 1} />
            {v.filter((w) => w.encendida).map((w, j) => (
              <Rect key={j} x={w.x} y={w.y} width={0.9} height={1.3} fill={p.luz} opacity={e.plano === 1 ? (noche ? 0.9 : 0.55) : noche ? 0.5 : 0.35} />
            ))}
          </G>
        ))}
        {/* Una grúa sobre el edificio más alto del plano cercano. */}
        {(() => {
          const alto = ciudad.filter((c) => c.e.plano === 1).sort((a, b) => b.e.alto - a.e.alto)[0]?.e;
          if (!alto) return null;
          const cx = alto.x + alto.ancho * 0.7;
          const top = ALTO - alto.alto;
          return (
            <G stroke={p.cerca} strokeWidth={0.45}>
              <Line x1={cx} y1={top} x2={cx} y2={top - 14} />
              <Line x1={cx - 9} y1={top - 14} x2={cx + 6} y2={top - 14} />
              <Line x1={cx} y1={top - 16.5} x2={cx - 9} y2={top - 14} />
              <Line x1={cx - 7.5} y1={top - 14} x2={cx - 7.5} y2={top - 8} strokeWidth={0.2} />
            </G>
          );
        })()}
      </Svg>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, respira]}>
        <LinearGradient colors={p.resplandor} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {/* Velo: el texto que va directo sobre el fondo se lee igual de noche y de día. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: p.velo }]} />
    </View>
  );
}
