/** Cuadrícula de tarjetas con baldosa: para elegir de un vistazo cosas cortas, en vez de filas largas todas iguales. */
import { Pressable, View } from 'react-native';
import { Glass } from './glass';
import { Tile3D } from './icons';
import { T } from './text';

export interface Tile {
  key: string;
  emoji: string;
  label: string;
  hint?: string;
  onPress: () => void;
  /** Opacidad base (1 por defecto). Usar < 1 para atenuar baldosas no disponibles. */
  opacity?: number;
}

export function TileGrid({ items, columns = 2 }: { items: Tile[]; columns?: 2 | 3 | 4 }) {
  const narrow = columns >= 3;
  const tight = columns === 4;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: 8 }}>
      {items.map((it) => (
        <View key={it.key} style={{ width: `${100 / columns}%`, paddingHorizontal: 4 }}>
          <Pressable
            onPress={it.onPress}
            accessibilityRole="button"
            accessibilityLabel={it.hint ? `${it.label}. ${it.hint}` : it.label}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.7 : (it.opacity ?? 1) })}
          >
            <Glass raised style={{ flex: 1, borderRadius: 18, paddingVertical: tight ? 10 : 12, paddingHorizontal: narrow ? 4 : 12, gap: tight ? 4 : 6, alignItems: 'center' }}>
              <Tile3D emoji={it.emoji} size={tight ? 34 : 40} />
              <T size={tight ? 10 : narrow ? 11 : 13} weight="semibold" numberOfLines={2} style={{ textAlign: 'center' }}>{it.label}</T>
              {it.hint && !tight ? (
                <T size={10} tone="muted" numberOfLines={2} style={{ textAlign: 'center' }}>{it.hint}</T>
              ) : null}
            </Glass>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
