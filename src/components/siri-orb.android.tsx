import { requireNativeView } from 'expo';
import { View, type ViewProps } from 'react-native';
import type { OrbState } from './siri-orb';

export type { OrbState } from './siri-orb';

const NativeOrb = requireNativeView<ViewProps & { state: OrbState; band?: boolean }>('PyroHornsLlama');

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

/** P64: la franja de voz de lado a lado (orbe de fuera). No recibe toques: los recibe quien la envuelve. */
export function SpeechBand({ height, state }: { height: number; state: OrbState }) {
  return (
    <View pointerEvents="none" style={{ alignSelf: 'stretch', height }}>
      <NativeOrb band state={state} style={{ width: '100%', height }} />
    </View>
  );
}
