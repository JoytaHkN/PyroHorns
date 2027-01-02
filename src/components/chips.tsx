import { Pressable, View } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { T } from './text';

/** Opciones en fila: una elegida, se cambia con un toque. */
export function Chips<V extends string>({ values, value, onPick }: { values: { id: V; label: string }[]; value: V; onPick: (v: V) => void }) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {values.map((v) => (
        <Pressable
          key={v.id}
          onPress={() => onPick(v.id)}
          accessibilityRole="radio"
          accessibilityState={{ checked: v.id === value }}
          style={{ borderRadius: 999, borderWidth: 1, borderColor: v.id === value ? pal.ink : pal.line, backgroundColor: v.id === value ? pal.surface2 : 'transparent', paddingHorizontal: 14, paddingVertical: 6, minHeight: 48, justifyContent: 'center' }}
        >
          <T size={13} weight={v.id === value ? 'semibold' : 'regular'}>{v.label}</T>
        </Pressable>
      ))}
    </View>
  );
}
