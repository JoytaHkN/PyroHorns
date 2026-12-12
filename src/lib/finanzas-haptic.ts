/** La vibración de Finanzas: corta, con tres fuerzas y un interruptor (como en Tally). */
import { Platform, Vibration } from 'react-native';
import { useFinanzas } from '@/store/finanzas';

export const STRENGTH_MS = { suave: 6, normal: 14, fuerte: 30 } as const;

export function finTap(): void {
  const f = useFinanzas.getState();
  if (Platform.OS === 'android' && f.haptics) Vibration.vibrate(STRENGTH_MS[f.hapticStrength]);
}
