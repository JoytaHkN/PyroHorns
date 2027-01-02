import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, View, type ImageStyle, type StyleProp } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { COLOR_ERROR } from '@/theme/tokens';
import { terminoBien, type EstadoMascota } from '@/lib/vivo';
import { T } from './text';

const ORB = require('../../assets/brand/orb-icon.png');

/**
 * Ibex en su esfera de cristal (P42): el mismo dibujo que el icono y el arranque (scripts/make-icon.py).
 * P097 (capa 5): con `estado` cuenta lo que pasa: «trabajando» respira despacio; al terminar bien muestra ✓ un momento; «error» muestra «!».
 * Sin `estado` es la imagen de siempre.
 */
export function Mascot({ size = 40, style, estado }: { size?: number; style?: StyleProp<ImageStyle>; estado?: EstadoMascota }) {
  // La esfera ocupa el 84 % de la imagen (el resto es su resplandor): se agranda para que mida lo pedido.
  const full = size * 1.18;
  const escala = useSharedValue(1);
  const [celebra, setCelebra] = useState(false);
  const antes = useRef<EstadoMascota | null>(null);
  const reducir = useRef(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reducir.current = v));
  }, []);
  useEffect(() => {
    if (!estado) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    if (estado === 'trabajando' && !reducir.current) {
      escala.value = withRepeat(withSequence(withTiming(1.05, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) })), -1);
    } else {
      cancelAnimation(escala);
      escala.value = withTiming(1, { duration: 200 });
    }
    if (terminoBien(antes.current, estado)) {
      setCelebra(true);
      if (!reducir.current) escala.value = withSequence(withTiming(1.12, { duration: 160 }), withSpring(1, { damping: 6, stiffness: 180 }));
      t = setTimeout(() => setCelebra(false), 1800);
    }
    antes.current = estado;
    return () => t && clearTimeout(t);
  }, [estado, escala]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }));
  const marca = estado === 'error' ? '!' : celebra ? '✓' : null;
  return (
    <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, st]}>
      <Image source={ORB} style={[{ width: full, height: full }, style]} accessibilityLabel={estado === 'error' ? 'PyroHorns, con un problema' : estado === 'trabajando' ? 'PyroHorns, trabajando' : 'PyroHorns'} />
      {marca ? (
        <View style={{ position: 'absolute', right: -size * 0.02, bottom: size * 0.02, width: Math.max(18, size * 0.24), height: Math.max(18, size * 0.24), borderRadius: 99, backgroundColor: estado === 'error' ? COLOR_ERROR : '#22C55E', alignItems: 'center', justifyContent: 'center' }}>
          <T weight="bold" size={Math.max(11, size * 0.14)} maxScale={1} leading={1} style={{ color: '#fff' }}>{marca}</T>
        </View>
      ) : null}
    </Animated.View>
  );
}
