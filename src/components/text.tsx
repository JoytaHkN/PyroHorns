import { useState } from 'react';
import { Platform, StyleSheet, Text, type TextLayoutEvent, type TextProps } from 'react-native';
import { tamanoDeEscala } from '@/lib/escala-tipo';
import { bajarTamano, cortaPalabra } from '@/lib/texto-lineas';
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
  /** Tope del tamaño de letra de Ajustes para los rótulos fijos (cabeceras, barra inferior): con letra enorme no se llevan toda la pantalla. */
  maxScale?: number;
  /**
   * Android parte una palabra a mitad cuando es más ancha que la caja. Con esto, si al dibujarse una línea termina a mitad de
   * palabra, el tamaño baja por pasos hasta que quepa (con un suelo). Para rótulos de una o dos líneas (títulos); en los demás
   * sistemas no hace falta y no hace nada. Ver `lib/texto-lineas.ts`.
   */
  noWordBreak?: boolean;
}

const SIN_PARTIR = { paso: 0.1, suelo: 0.6 } as const;

/** Texto con la tipografía Sora / JetBrains Mono y colores de la paleta. */
export function T({ weight = 'regular', size = 15, tone = 'text', leading = 1.4, justify, maxScale, noWordBreak = false, style, onTextLayout, ...rest }: TProps) {
  const pal = usePalette();
  const theme = useTheme();
  // Tamaño de letra de Ajustes: el código (weight «mono») escala aparte de la interfaz.
  const scale = useSettings((s) => (weight === 'mono' ? s.codeFontScale : s.uiFontScale));
  const tope = maxScale ? Math.min(scale, maxScale) : scale;
  const scaled = Math.round(tamanoDeEscala(size) * tope);
  // Las mayúsculas las pone Android según el idioma del teléfono: con turco, «inteligente» salía «İNTELİGENTE» (probador Mehmet).
  // Se hacen aquí, con las reglas del español, y el estilo ya no pide la transformación.
  const flat = style ? StyleSheet.flatten(style) : undefined;
  const upper = flat?.textTransform === 'uppercase' && typeof rest.children === 'string';
  // El texto tal como se dibuja (con sus mayúsculas, si las hay).
  const texto = typeof rest.children === 'string' ? (upper ? (rest.children as string).toLocaleUpperCase('es') : (rest.children as string)) : null;
  // Tamaño bajado a pasos mientras una palabra no quepa. Se guarda junto al texto al que corresponde: si el texto o su tamaño
  // cambian, vuelve a empezar desde el tamaño de partida sin más efectos.
  const clave = `${texto ?? ''}\u0000${scaled}`;
  const [medida, setMedida] = useState({ clave: '', factor: 1 });
  const ajuste = medida.clave === clave ? medida.factor : 1;
  const final = Math.round(scaled * ajuste);
  const alMedir = (e: TextLayoutEvent) => {
    onTextLayout?.(e);
    if (!noWordBreak || Platform.OS !== 'android' || texto === null || ajuste <= SIN_PARTIR.suelo) return;
    if (cortaPalabra(texto, e.nativeEvent.lines.map((l) => l.text))) setMedida({ clave, factor: bajarTamano(ajuste, SIN_PARTIR.paso, SIN_PARTIR.suelo) });
  };
  const color = tone === 'onPlasma' ? theme.onPlasma : pal[tone];
  // A la izquierda por defecto; el estilo que se pase (p. ej. `textAlign: 'center'`) va después y manda.
  const align =
    justify && justified({ justify, weight, fontFamily: style ? StyleSheet.flatten(style)?.fontFamily : undefined, os: Platform.OS, version: Platform.Version })
      ? ({ textAlign: 'justify' } as const)
      : null;
  return (
    <Text
      // Corte de líneas simple (Android); si aun así una palabra no cabe, `noWordBreak` baja el tamaño para que no quede partida.
      textBreakStrategy="simple"
      lineBreakStrategyIOS="push-out"
      {...rest}
      onTextLayout={alMedir}
      {...(upper ? { children: (rest.children as string).toLocaleUpperCase('es') } : {})}
      style={[{ fontFamily: FAMILY[weight], fontSize: final, color, lineHeight: Math.round(final * leading) }, align, style, upper ? { textTransform: 'none' } : null]}
    />
  );
}
