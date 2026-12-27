import { Platform, StyleSheet, Text, type TextProps } from 'react-native';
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
  /** Justificar (solo prosa larga de lectura). Por defecto, a la izquierda; ver `justified` en theme/justify.ts. */
  justify?: boolean;
}

/** Texto con la tipografía Sora / JetBrains Mono y colores de la paleta. */
export function T({ weight = 'regular', size = 15, tone = 'text', leading = 1.4, justify, style, ...rest }: TProps) {
  const pal = usePalette();
  const theme = useTheme();
  // Tamaño de letra de Ajustes: el código (weight «mono») escala aparte de la interfaz.
  const scale = useSettings((s) => (weight === 'mono' ? s.codeFontScale : s.uiFontScale));
  const scaled = Math.round(size * scale);
  const color = tone === 'onPlasma' ? theme.onPlasma : pal[tone];
  // A la izquierda por defecto; el estilo que se pase (p. ej. `textAlign: 'center'`) va después y manda.
  const align =
    justify && justified({ justify, weight, fontFamily: style ? StyleSheet.flatten(style)?.fontFamily : undefined, os: Platform.OS, version: Platform.Version })
      ? ({ textAlign: 'justify' } as const)
      : null;
  return (
    <Text
      {...rest}
      style={[{ fontFamily: FAMILY[weight], fontSize: scaled, color, lineHeight: Math.round(scaled * leading) }, align, style]}
    />
  );
}
