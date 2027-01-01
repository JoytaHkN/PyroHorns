/** La paleta de colores de las notas y el fondo que le toca a cada una según el tema. */
import { Pressable, View } from 'react-native';
import { T } from '@/components/text';
import { KEEP_COLORS, colorOf } from '@/lib/keep';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

/** El fondo de una nota con ese color (o null sin color). */
export function useCardColor(id: string | undefined): string | null {
  const dark = useSettings((s) => s.scheme) === 'dark';
  const c = colorOf(id);
  return c ? (dark ? c.dark : c.light) : null;
}

export function ColorPicker({ value, onChange }: { value: string | undefined; onChange: (id: string | undefined) => void }) {
  const pal = usePalette();
  const dark = useSettings((s) => s.scheme) === 'dark';
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Pressable hitSlop={12} onPress={() => onChange(undefined)} accessibilityRole="button" accessibilityLabel="Sin color" style={{ width: 38, height: 38, borderRadius: 19, borderWidth: value ? 1 : 3, borderColor: value ? pal.line : pal.ink, alignItems: 'center', justifyContent: 'center' }}>
        <T size={14} tone="muted">∅</T>
      </Pressable>
      {KEEP_COLORS.map((c) => (
        <Pressable hitSlop={12} key={c.id} onPress={() => onChange(c.id)} accessibilityRole="button" accessibilityLabel={c.label} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: dark ? c.dark : c.light, borderWidth: value === c.id ? 3 : 1, borderColor: value === c.id ? pal.ink : pal.line, alignItems: 'center', justifyContent: 'center' }}>
          {value === c.id ? <T size={14}>✓</T> : null}
        </Pressable>
      ))}
    </View>
  );
}
