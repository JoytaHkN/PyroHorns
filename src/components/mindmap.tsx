/** Mapa mental: el tema al centro y cada rama en su tarjeta de color. Toca una rama para plegarla. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { flatten, parseOutline } from '@/lib/mindmap';
import { usePalette, useTheme } from '@/theme/use-palette';
import { Glass } from './glass';
import { PlasmaGradient } from './plasma';
import { T } from './text';

export function MindMap({ text, subject }: { text: string; subject: string }) {
  const pal = usePalette();
  const theme = useTheme();
  const [closed, setClosed] = useState<number[]>([]);
  const root = parseOutline(text, subject);
  const colors = theme.orb;
  return (
    <View>
      <PlasmaGradient style={{ alignSelf: 'center', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12, maxWidth: '92%' }}>
        <T weight="bold" size={16} style={{ color: theme.onPlasma, textAlign: 'center' }}>{root.text}</T>
      </PlasmaGradient>
      {root.children.map((branch, i) => {
        const color = colors[i % colors.length]!;
        const points = flatten(branch);
        const open = !closed.includes(i);
        return (
          <View key={`${i}-${branch.text}`} style={{ flexDirection: 'row' }}>
            {/* El tronco y el brazo hacia la tarjeta. */}
            <View style={{ width: 22 }}>
              <View style={{ position: 'absolute', left: 9, top: 0, width: 3, borderRadius: 2, backgroundColor: color, height: i === root.children.length - 1 ? 34 : '100%' }} />
              <View style={{ position: 'absolute', left: 9, top: 32, width: 13, height: 3, borderRadius: 2, backgroundColor: color }} />
            </View>
            <View style={{ flex: 1, paddingTop: 12 }}>
              <Pressable
                onPress={() => setClosed((list) => (open ? [...list, i] : list.filter((n) => n !== i)))}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`Rama ${branch.text}`}
              >
                <Glass style={{ borderRadius: 18, padding: 12, gap: 8, borderLeftWidth: 4, borderLeftColor: color }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
                      <T size={13} weight="bold" style={{ color: theme.onPlasma }}>{String(i + 1)}</T>
                    </View>
                    <T weight="semibold" style={{ flex: 1 }}>{branch.text}</T>
                    {points.length ? <T size={12} tone="muted">{open ? '▾' : `▸ ${points.length}`}</T> : null}
                  </View>
                  {open
                    ? points.map((p, j) => (
                        <View key={j} style={{ flexDirection: 'row', gap: 8, marginLeft: 10 + p.depth * 16 }}>
                          <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, borderWidth: 2, borderColor: color, backgroundColor: p.depth ? 'transparent' : color }} />
                          <T size={13} style={{ flex: 1, color: pal.text }}>{p.text}</T>
                        </View>
                      ))
                    : null}
                </Glass>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}
