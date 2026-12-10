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
}

export function TileGrid({ items, columns = 2 }: { items: Tile[]; columns?: 2 | 3 }) {
  // A tres columnas hay poco ancho: letra menor y menos margen para que no se partan las palabras.
  const narrow = columns === 3;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: 8 }}>
      {items.map((it) => (
        <View key={it.key} style={{ width: `${100 / columns}%`, paddingHorizontal: 4 }}>
          <Pressable
            onPress={it.onPress}
            accessibilityRole="button"
            accessibilityLabel={it.hint ? `${it.label}. ${it.hint}` : it.label}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.7 : 1 })}
          >
            <Glass raised style={{ flex: 1, borderRadius: 20, paddingVertical: 12, paddingHorizontal: narrow ? 4 : 12, gap: 6, alignItems: 'center' }}>
              <Tile3D emoji={it.emoji} size={40} />
              <T size={narrow ? 11 : 13} weight="semibold" numberOfLines={3} style={{ textAlign: 'center' }}>{it.label}</T>
              {it.hint ? (
                <T size={11} tone="muted" numberOfLines={3} style={{ textAlign: 'center' }}>{it.hint}</T>
              ) : null}
            </Glass>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
