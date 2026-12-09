import { useWindowDimensions } from 'react-native';
import { layoutFor } from '@/lib/layout';

/** Se actualiza al girar la tablet o al dividir la pantalla. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return layoutFor(width, height);
}
