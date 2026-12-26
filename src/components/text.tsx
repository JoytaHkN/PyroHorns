import { StyleSheet, Text, type TextProps } from 'react-native';
import { justified } from '@/theme/justify';
import { fonts } from '@/theme/tokens';
import { useSettings } from '@/store/settings';
import { usePalette, useTheme } from '@/theme/use-palette';

type Weight = 'regular' | 'medium' | 'semibold' | 'bold' | 'mono';
const FAMILY: Record<Weight, string> = {
  regular: fonts.ui,
  medium: fonts.uiMedium,
  semibold: fonts.uiSemi,
  bold: fonts.uiBold,
  mono: fonts.mono,
};

interface TProps extends TextProps {
  weight?: Weight;
  size?: number;
  tone?: 'text' | 'muted' | 'ink' | 'onPlasma' | 'error';
  /** Interlineado en proporción al tamaño (1,4 por defecto). Sigue al tamaño de letra de Ajustes; un `lineHeight` fijo no. */
  leading?: number;
}

/** Texto con la tipografía Sora / JetBrains Mono y colores de la paleta. */
export function T({ weight = 'regular', size = 15, tone = 'text', leading = 1.4, style, ...rest }: TProps) {
  const pal = usePalette();
  const theme = useTheme();
  // Tamaño de letra de Ajustes: el código (weight «mono») escala aparte de la interfaz.
  const scale = useSettings((s) => (weight === 'mono' ? s.codeFontScale : s.uiFontScale));
  const scaled = Math.round(size * scale);
  const color = tone === 'onPlasma' ? theme.onPlasma : pal[tone];
  // Justificado por defecto; el estilo que se pase (p. ej. `textAlign: 'center'`) va después y lo reemplaza.
  const align = justified(weight, style ? StyleSheet.flatten(style)?.fontFamily : undefined) ? ({ textAlign: 'justify' } as const) : null;
  return (
    <Text
      {...rest}
      style={[{ fontFamily: FAMILY[weight], fontSize: scaled, color, lineHeight: Math.round(scaled * leading) }, align, style]}
    />
  );
}
