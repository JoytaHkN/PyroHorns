/** Botón del globo de los orbes: lo que se diga busca en internet mientras esté encendido. */
import { Pressable, View } from 'react-native';
import { usePalette, useTheme } from '@/theme/use-palette';
import { useGlass } from './glass';
import { Icon } from './icons';
import { PlasmaGradient } from './plasma';
import { T } from './text';

export function WebToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  const pal = usePalette();
  const look = useGlass();
  const { onPlasma } = useTheme();
  const label = (
    <>
      <Icon name="globe" size={20} color={on ? onPlasma : pal.muted} />
      <T size={13} weight="semibold" style={{ color: on ? onPlasma : pal.muted }}>
        {on ? 'Internet activado' : 'Internet'}
      </T>
    </>
  );
  const box = { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 24, paddingHorizontal: 16 } as const;
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Buscar en internet">
      {on ? (
        <PlasmaGradient style={box}>{label}</PlasmaGradient>
      ) : (
        <View style={[box, { borderWidth: 1, borderColor: look.border, backgroundColor: look.chip }]}>{label}</View>
      )}
    </Pressable>
  );
}
