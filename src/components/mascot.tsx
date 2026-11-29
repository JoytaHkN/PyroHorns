import { Image, type ImageStyle, type StyleProp } from 'react-native';

const ORB = require('../../assets/brand/orb-icon.png');

/** Ibex en su esfera de cristal (P42): el mismo dibujo que el icono y el arranque (scripts/make-icon.py). */
export function Mascot({ size = 40, style }: { size?: number; style?: StyleProp<ImageStyle> }) {
  // La esfera ocupa el 84 % de la imagen (el resto es su resplandor): se agranda para que mida lo pedido.
  const full = size * 1.18;
  return <Image source={ORB} style={[{ width: full, height: full, margin: -(full - size) / 2 }, style]} accessibilityLabel="PyroHorns" />;
}
