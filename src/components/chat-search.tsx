/** Barra de búsqueda dentro de un chat (la lupa): escribe, y las flechas saltan entre las coincidencias. */
import { Pressable, TextInput, View } from 'react-native';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { useGlass } from './glass';
import { Icon } from './icons';
import { T } from './text';

export function ChatSearchBar({ query, onQuery, count, index, onStep, onClose }: {
  query: string;
  onQuery: (q: string) => void;
  count: number;
  index: number;
  onStep: (direction: 1 | -1) => void;
  onClose: () => void;
}) {
  const pal = usePalette();
  const look = useGlass();
  const arrow = (label: string, glyph: string, direction: 1 | -1) => (
    <Pressable onPress={() => onStep(direction)} disabled={!count} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={{ paddingHorizontal: 8, opacity: count ? 1 : 0.35 }}>
      <T size={18}>{glyph}</T>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 10, marginBottom: 6, paddingHorizontal: 12, borderRadius: 16, backgroundColor: look.chip, borderWidth: 1, borderColor: look.border }}>
      <Icon name="search" size={18} color={pal.muted} />
      <TextInput
        value={query}
        onChangeText={onQuery}
        autoFocus
        autoCorrect={false}
        placeholder="Buscar en este chat"
        placeholderTextColor={pal.muted}
        accessibilityLabel="Buscar en este chat"
        returnKeyType="search"
        onSubmitEditing={() => onStep(1)}
        style={{ flex: 1, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 8 }}
      />
      <T size={12} tone="muted">{query.trim().length < 2 ? '' : count ? `${index + 1} de ${count}` : 'Sin resultados'}</T>
      {arrow('Anterior', '▲', -1)}
      {arrow('Siguiente', '▼', 1)}
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar la búsqueda" hitSlop={8}>
        <Icon name="close" size={18} color={pal.muted} />
      </Pressable>
    </View>
  );
}
