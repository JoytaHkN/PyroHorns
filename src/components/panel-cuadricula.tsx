/**
 * P056: el panel de los diagramas de «Aprender informática» (bordes redondeados y una cuadrícula de puntos suave detrás), para
 * usarlo en los diagramas del chat y de los cuadernos. Da el ancho medido a quien lo use, porque los SVG necesitan números.
 */
import { useId, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { usePalette } from '@/theme/use-palette';

export function PanelCuadricula({ children, alto, style, accessibilityLabel }: { children: (ancho: number) => ReactNode; alto?: number; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const pal = usePalette();
  const [ancho, setAncho] = useState(0);
  const [altoMedido, setAltoMedido] = useState(0);
  const id = `cuadricula-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const h = alto ?? altoMedido;
  return (
    <View
      onLayout={(e) => {
        setAncho(Math.round(e.nativeEvent.layout.width));
        setAltoMedido(Math.round(e.nativeEvent.layout.height));
      }}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      style={[{ borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: pal.line, backgroundColor: pal.surface }, alto ? { height: alto } : null, style]}
    >
      {ancho && h ? (
        <Svg width={ancho} height={h} style={{ position: 'absolute' }} pointerEvents="none">
          <Defs>
            <Pattern id={id} width={16} height={16} patternUnits="userSpaceOnUse">
              <Circle cx={8} cy={8} r={0.9} fill={pal.line} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={ancho} height={h} fill={`url(#${id})`} opacity={0.7} />
        </Svg>
      ) : null}
      {children(ancho)}
    </View>
  );
}
