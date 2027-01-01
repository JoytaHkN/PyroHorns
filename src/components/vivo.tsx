/**
 * P097 (capas 4 y 5 de «Aire y Cristal»): lo que se mide se ve moverse. Barras que crecen, columnas que suben y números que corren al
 * entrar o cambiar, con el mismo ritmo en toda la app. Usan Reanimated (no ocupan el hilo de JavaScript) y con «reducir animaciones»
 * saltan directo al valor final. El valor final siempre es el correcto aunque la animación se interrumpa.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { entre, llenado } from '@/lib/vivo';
import { usePalette } from '@/theme/use-palette';

/** Cuánto tarda en llegar a su valor y con qué frenado (rápido al principio, suave al final). */
export const VIVO_MS = 700;
const CURVA = Easing.out(Easing.cubic);

/** ¿El sistema pidió menos movimiento? Se consulta una vez y se recuerda. */
function useMenosMovimiento(): boolean {
  const [reducir, setReducir] = useState(false);
  useEffect(() => {
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => vivo && setReducir(v));
    return () => {
      vivo = false;
    };
  }, []);
  return reducir;
}

/** Una barra de progreso que se llena con suavidad. `fill` pone lo de dentro (un degradado, por ejemplo); si no, un color liso. */
export function BarraViva({ percent, color, alto = 7, fondo, margenArriba, fill }: { percent: number; color?: string; alto?: number; fondo?: string; margenArriba?: number; fill?: (style: StyleProp<ViewStyle>) => ReactNode }) {
  const pal = usePalette();
  const reducir = useMenosMovimiento();
  const w = useSharedValue(0);
  const meta = llenado(percent);
  useEffect(() => {
    w.value = reducir ? meta : withTiming(meta, { duration: VIVO_MS, easing: CURVA });
  }, [meta, reducir, w]);
  const st = useAnimatedStyle(() => ({ width: `${w.value}%` as DimensionValue }));
  return (
    <View style={{ height: alto, borderRadius: alto / 2, backgroundColor: fondo ?? pal.surface2, overflow: 'hidden', ...(margenArriba ? { marginTop: margenArriba } : {}) }}>
      {fill ? (
        <Animated.View style={[{ height: '100%', borderRadius: alto / 2 }, st]}>{fill({ width: '100%', height: '100%', borderRadius: alto / 2 })}</Animated.View>
      ) : (
        <Animated.View style={[{ height: '100%', borderRadius: alto / 2, backgroundColor: color ?? pal.ink }, st]} />
      )}
    </View>
  );
}

/** Una columna de un gráfico de barras que sube hasta su altura. */
export function ColumnaViva({ alto, color, ancho, radio = 7, minimo = 3 }: { alto: number; color: string; ancho?: DimensionValue; radio?: number; minimo?: number }) {
  const reducir = useMenosMovimiento();
  const meta = Math.max(minimo, Number.isFinite(alto) ? alto : minimo);
  const h = useSharedValue(minimo);
  useEffect(() => {
    h.value = reducir ? meta : withTiming(meta, { duration: VIVO_MS, easing: CURVA });
  }, [meta, reducir, h]);
  const st = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[{ width: ancho ?? '100%', borderRadius: radio, backgroundColor: color }, st]} />;
}

/** Un número que corre desde el valor anterior hasta el nuevo. Devuelve el valor a mostrar en este instante (el final, al terminar). */
export function useContador(valor: number, ms = VIVO_MS): number {
  const reducir = useMenosMovimiento();
  const [mostrado, setMostrado] = useState(reducir ? valor : 0);
  useEffect(() => {
    if (reducir || !Number.isFinite(valor)) {
      setMostrado(valor);
      return;
    }
    const desde = mostrado;
    const t0 = Date.now();
    let raf = 0;
    const paso = () => {
      const avance = (Date.now() - t0) / ms;
      // Frenado cúbico: rápido al comienzo, suave al llegar.
      setMostrado(entre(desde, valor, 1 - Math.pow(1 - Math.min(1, avance), 3)));
      if (avance < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
    // Solo cuando cambia la meta: `mostrado` es el punto de partida, no una dependencia.
  }, [valor, ms, reducir]); // eslint-disable-line react-hooks/exhaustive-deps
  return mostrado;
}
