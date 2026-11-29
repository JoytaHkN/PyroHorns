import { requireNativeView } from 'expo';
import { View, type ViewProps } from 'react-native';
import type { OrbState } from './siri-orb';

export type { OrbState } from './siri-orb';

const NativeOrb = requireNativeView<ViewProps & { state: OrbState }>('PyroHornsLlama');

/**
 * Orbe de cristal (P40), dibujado en nativo. La esfera ocupa el 70 % de `size`; el resto es su resplandor. No recibe toques:
 * los recibe quien lo envuelve.
 */
export function SiriOrb({ size, state }: { size: number; state: OrbState }) {
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <NativeOrb state={state} style={{ width: size, height: size }} />
    </View>
  );
}
