import { View } from 'react-native';
import { PlasmaGradient } from './plasma';

/** `paused`: tapado o fuera de pantalla, no se dibuja. */
export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused';

/** Fuera de Android (visor web) no hay orbe nativo: un círculo Plasma ocupa su lugar. */
export function SiriOrb({ size }: { size: number; state: OrbState }) {
  const circle = size * 0.7;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <PlasmaGradient style={{ width: circle, height: circle, borderRadius: circle / 2 }} />
    </View>
  );
}

export function SpeechBand({ height }: { height: number; state: OrbState }) {
  return <PlasmaGradient style={{ alignSelf: 'stretch', height }} />;
}
