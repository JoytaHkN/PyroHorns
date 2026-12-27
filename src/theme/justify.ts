import { fonts } from './tokens';

/**
 * Primera versión de Android que dibuja bien el texto justificado de React Native (Android 15, API 35).
 *
 * En Android 8–14 (API 26–34) el `TextView` de React Native (`ReactTextView`) dibuja con `DynamicLayout`, que se usa con
 * todo texto con estilos y siempre con `selectable` (`TextView.useDynamicLayout()`). Ese `DynamicLayout` corta las líneas
 * en modo justificado —el cortador de minikin deja encoger cada espacio hasta 1/3 (`SHRINKABILITY`), así que una línea
 * puede quedar unos dp más ancha que la caja— pero guarda el modo en un campo propio y no se lo pasa a `Layout`, que
 * dibuja la línea sin justificar y sin encoger. Resultado: borde derecho irregular y las líneas llenas se salen de la
 * caja; con `selectable` el `TextView` las recorta (`clipRect` en `onDraw`) y se pierde medio carácter. Android 15 ya le
 * pasa el modo a `Layout` (constructor nuevo) y la justificación se dibuja encogida, dentro del ancho.
 */
export const JUSTIFY_MIN_ANDROID_API = 35;

/**
 * ¿Se justifica este texto? Pedido del usuario (2026-12-27): **a la izquierda por defecto** y justificado solo donde se
 * pide (`justify`: prosa larga de lectura) y sin estirar de más. Nunca el código ni lo monoespaciado (se descuadran las
 * columnas) ni en Android 14 o anterior (ver `JUSTIFY_MIN_ANDROID_API`). Un `textAlign` propio siempre manda.
 */
export function justified(o: {
  justify?: boolean | undefined;
  weight?: string | undefined;
  fontFamily?: unknown;
  os: string;
  version: number | string;
}): boolean {
  if (!o.justify || o.weight === 'mono' || o.fontFamily === fonts.mono) return false;
  if (o.os !== 'android') return true;
  const api = typeof o.version === 'number' ? o.version : Number.parseInt(o.version, 10);
  return Number.isFinite(api) && api >= JUSTIFY_MIN_ANDROID_API;
}
