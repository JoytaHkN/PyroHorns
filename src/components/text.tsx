import { Text, type TextProps } from 'react-native';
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
  tone?: 'text' | 'muted' | 'ink' | 'onPlasma';
}

/** Texto con la tipografía Sora / JetBrains Mono y colores de la paleta. */
export function T({ weight = 'regular', size = 15, tone = 'text', style, ...rest }: TProps) {
  const pal = usePalette();
  const theme = useTheme();
  // Tamaño de letra de Ajustes: el código (weight «mono») escala aparte de la interfaz.
  const scale = useSettings((s) => (weight === 'mono' ? s.codeFontScale : s.uiFontScale));
  const scaled = Math.round(size * scale);
  const color = tone === 'onPlasma' ? theme.onPlasma : pal[tone];
  return (
    <Text
      {...rest}
      style={[{ fontFamily: FAMILY[weight], fontSize: scaled, color, lineHeight: Math.round(scaled * 1.4) }, style]}
    />
  );
}
