/**
 * P097, capa 5 de «Aire y Cristal»: el estado se ve en el objeto. `AnilloMeta` (un anillo con degradado que se dibuja y, al cumplirse,
 * da un latido y muestra ✓) y `VasoMeta` (un vaso de vidrio que se llena). Sin animaciones si el sistema pide menos movimiento.
 * El valor final siempre es el correcto aunque la animación se interrumpa.
 */
import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Circle, Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import { COLOR_ERROR } from '@/theme/tokens';
import { cruzaMeta, estadoMeta, llenado } from '@/lib/vivo';
import { usePalette, useTheme } from '@/theme/use-palette';
import { T } from './text';

const ACircle = Animated.createAnimatedComponent(Circle);
const ARect = Animated.createAnimatedComponent(Rect);
const MS = 700;
const CURVA = Easing.out(Easing.cubic);

/** Latido al cumplirse la meta (solo al cruzar el 100 %, no al abrir ya cumplida) y aviso a quien lo pida. */
export function useAlCompletar(percent: number, alCompletar?: () => void) {
  const antes = useRef<number | null>(null);
  const escala = useSharedValue(1);
  const reducir = useRef(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reducir.current = v));
  }, []);
  useEffect(() => {
    if (cruzaMeta(antes.current, percent)) {
      if (!reducir.current) escala.value = withSequence(withTiming(1.14, { duration: 160 }), withSpring(1, { damping: 6, stiffness: 180 }));
      alCompletar?.();
    }
    antes.current = percent;
  }, [percent]); // eslint-disable-line react-hooks/exhaustive-deps
  return useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }));
}

export function AnilloMeta({ percent, size = 84, stroke = 9, label, sub, error = false, limite = false, alCompletar }: { percent: number; size?: number; stroke?: number; label: string; sub?: string; error?: boolean; limite?: boolean; alCompletar?: () => void }) {
  const theme = useTheme();
  const pal = usePalette();
  const p = llenado(percent);
  // `limite`: un tope (presupuesto) que no se quiere alcanzar: pasarse es un fallo y no se celebra.
  const estado = estadoMeta(p, error || (limite && p >= 100));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(p / 100, { duration: MS, easing: CURVA });
  }, [p, v]);
  const props = useAnimatedProps(() => ({ strokeDasharray: `${c * v.value} ${c}` }));
  const latido = useAlCompletar(limite ? 0 : p, alCompletar);
  const fin = theme.colors[theme.colors.length - 1] ?? theme.colors[0];
  return (
    <Animated.View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, latido]}
      accessibilityLabel={`${label}, ${Math.round(p)}%${estado === 'completo' ? ', cumplida' : estado === 'error' ? (limite ? ', tope superado' : ', con error') : ''}`}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGradient id="anilloMeta" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.colors[0]} />
            <Stop offset="1" stopColor={fin} />
          </SvgGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={pal.surface2} strokeWidth={stroke} fill="none" />
        <ACircle animatedProps={props} cx={size / 2} cy={size / 2} r={r} stroke={estado === 'error' ? COLOR_ERROR : 'url(#anilloMeta)'} strokeWidth={stroke} strokeLinecap="round" fill="none" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {/* Con letra muy grande el texto se encoge para caber dentro del anillo (antes partía «lecciones»). */}
      <T weight="bold" size={size > 70 ? 20 : 14} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ maxWidth: size - stroke * 2 - 4, textAlign: 'center' }}>
        {estado === 'completo' ? '✓' : label}
      </T>
      {sub && estado !== 'completo' ? <T size={10} tone="muted" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ maxWidth: size - stroke * 2 - 4, textAlign: 'center' }}>{sub}</T> : null}
    </Animated.View>
  );
}

/** Un vaso de vidrio que se llena. */
export function VasoMeta({ percent, ancho = 64, alto = 88, etiqueta, error = false, alCompletar }: { percent: number; ancho?: number; alto?: number; etiqueta: string; error?: boolean; alCompletar?: () => void }) {
  const theme = useTheme();
  const pal = usePalette();
  const p = llenado(percent);
  const estado = estadoMeta(p, error);
  const borde = 3;
  const interior = alto - borde * 2;
  const nivel = useSharedValue(0);
  useEffect(() => {
    nivel.value = withTiming(p / 100, { duration: MS, easing: CURVA });
  }, [p, nivel]);
  const props = useAnimatedProps(() => ({ y: borde + interior * (1 - nivel.value), height: interior * nivel.value + 1 }));
  const latido = useAlCompletar(p, alCompletar);
  // El vaso se ensancha hacia arriba, como un vaso de verdad.
  const a = ancho;
  const forma = `M ${a * 0.1} ${borde} L ${a * 0.9} ${borde} L ${a * 0.8} ${alto - borde - 6} Q ${a * 0.79} ${alto - borde} ${a * 0.7} ${alto - borde} L ${a * 0.3} ${alto - borde} Q ${a * 0.21} ${alto - borde} ${a * 0.2} ${alto - borde - 6} Z`;
  const fin = theme.colors[theme.colors.length - 1] ?? theme.colors[0];
  return (
    <Animated.View style={[{ width: ancho, height: alto, alignItems: 'center', justifyContent: 'center' }, latido]} accessibilityLabel={`${etiqueta}, ${Math.round(p)}%${estado === 'completo' ? ', cumplida' : ''}`}>
      <Svg width={ancho} height={alto}>
        <Defs>
          <SvgGradient id="liquidoMeta" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={estado === 'error' ? COLOR_ERROR : theme.colors[0]} stopOpacity={0.95} />
            <Stop offset="1" stopColor={estado === 'error' ? COLOR_ERROR : fin} stopOpacity={0.85} />
          </SvgGradient>
          <ClipPath id={`dentroVaso${ancho}x${alto}`}><Path d={forma} /></ClipPath>
        </Defs>
        <Path d={forma} fill={pal.surface2} opacity={0.5} />
        <ARect animatedProps={props} x={0} width={ancho} fill="url(#liquidoMeta)" clipPath={`url(#dentroVaso${ancho}x${alto})`} />
        <Path d={forma} fill="none" stroke={pal.line} strokeWidth={1.6} strokeLinejoin="round" />
        {/* El brillo del vidrio */}
        <Path d={`M ${a * 0.22} ${borde + 8} L ${a * 0.27} ${alto - 24}`} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={2.4} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}
