import { ActivityIndicator, type ActivityIndicatorProps } from 'react-native';
import { usePalette } from '@/theme/use-palette';

/** Rueda de carga con el acento del tema (sin color, Android la pinta en el verde azulado del sistema). */
export function Spinner(props: ActivityIndicatorProps) {
  const pal = usePalette();
  return <ActivityIndicator color={pal.ink} {...props} />;
}
