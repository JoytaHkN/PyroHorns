/**
 * Mapa conceptual real (nodos y aristas con react-native-svg), alternativa visual al árbol de components/mindmap.tsx.
 * Layout radial determinista: el tema va al centro, las ramas se reparten en círculo y cada sub-punto se reparte en
 * un sector alrededor de su rama. Pellizcar para acercar, arrastrar para mover, tocar un nodo resalta sus hijos.
 */
import { useMemo, useState } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { parseOutline, type MapNode } from '@/lib/mindmap';
import { useTheme } from '@/theme/use-palette';

interface Positioned {
  id: string;
  text: string;
  x: number;
  y: number;
  depth: number;
  color: string;
  parentId: string | null;
}

const R1 = 120;
const R2 = 95;
const SECTOR = Math.PI / 2.6;

function layout(root: MapNode, colors: readonly string[]): Positioned[] {
  const out: Positioned[] = [{ id: 'root', text: root.text, x: 0, y: 0, depth: 0, color: colors[0] ?? '#888', parentId: null }];
  const n = root.children.length || 1;
  root.children.forEach((branch, i) => {
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = R1 * Math.cos(angle);
    const y = R1 * Math.sin(angle);
    const color = colors[i % colors.length]!;
    const branchId = `b${i}`;
    out.push({ id: branchId, text: branch.text, x, y, depth: 1, color, parentId: 'root' });
    const m = branch.children.length;
    branch.children.slice(0, 6).forEach((leaf, j) => {
      const a2 = m > 1 ? angle - SECTOR / 2 + (j / (m - 1)) * SECTOR : angle;
      out.push({ id: `${branchId}l${j}`, text: leaf.text, x: x + R2 * Math.cos(a2), y: y + R2 * Math.sin(a2), depth: 2, color, parentId: branchId });
    });
  });
  return out;
}

const wrap = (text: string, maxChars: number) => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
};

export function MindMapGraph({ text, subject }: { text: string; subject: string }) {
  const theme = useTheme();
  const root = useMemo(() => parseOutline(text, subject), [text, subject]);
  const nodes = useMemo(() => layout(root, theme.orb), [root, theme.orb]);
  const [active, setActive] = useState<string | null>(null);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const descendants = useMemo(() => {
    if (!active) return null;
    const set = new Set([active]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const n of nodes) if (n.parentId && set.has(n.parentId) && !set.has(n.id)) (set.add(n.id), (changed = true));
    }
    return set;
  }, [active, nodes]);

  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onStart(() => {
      startScale.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = Math.min(3, Math.max(0.5, startScale.value * e.scale));
    });
  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = tx.value;
      startY.value = ty.value;
    })
    .onUpdate((e) => {
      tx.value = startX.value + e.translationX;
      ty.value = startY.value + e.translationY;
    });
  const gesture = Gesture.Simultaneous(pinch, pan);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] }));

  const size = 440;
  const half = size / 2;

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width: size, height: size, alignSelf: 'center', overflow: 'hidden' }, style]}>
        <Svg width={size} height={size} viewBox={`${-half} ${-half} ${size} ${size}`}>
          <G>
            {nodes
              .filter((n) => n.parentId)
              .map((n) => {
                const parent = byId.get(n.parentId!)!;
                const dim = active && descendants && !descendants.has(n.id) && !descendants.has(n.parentId!);
                return <Line key={`e${n.id}`} x1={parent.x} y1={parent.y} x2={n.x} y2={n.y} stroke={n.color} strokeWidth={n.depth === 1 ? 2.5 : 1.5} opacity={dim ? 0.15 : 0.55} />;
              })}
          </G>
          {nodes.map((n) => {
            const dim = active && descendants && !descendants.has(n.id);
            const lines = wrap(n.text, n.depth === 0 ? 16 : n.depth === 1 ? 14 : 12);
            const w = Math.max(56, Math.max(...lines.map((l) => l.length)) * 6.4 + 16);
            const h = lines.length * 13 + 16;
            return (
              <G key={n.id} opacity={dim ? 0.25 : 1} onPress={() => setActive((a) => (a === n.id ? null : n.id))}>
                {n.depth === 0 ? (
                  <Circle cx={n.x} cy={n.y} r={40} fill={n.color} />
                ) : (
                  <Rect x={n.x - w / 2} y={n.y - h / 2} width={w} height={h} rx={12} fill={n.depth === 1 ? n.color : '#00000000'} fillOpacity={n.depth === 1 ? 1 : 0.08} stroke={n.color} strokeWidth={n.depth === 2 ? 1.5 : 0} />
                )}
                {lines.map((l, j) => (
                  <SvgText
                    key={j}
                    x={n.x}
                    y={n.y + j * 13 - (lines.length - 1) * 6.5 + (n.depth === 0 ? 5 : 4)}
                    fontSize={n.depth === 0 ? 13 : n.depth === 1 ? 11 : 10}
                    fontWeight={n.depth <= 1 ? 'bold' : '600'}
                    fill={n.depth === 0 || n.depth === 1 ? '#fff' : n.color}
                    textAnchor="middle"
                  >
                    {l}
                  </SvgText>
                ))}
              </G>
            );
          })}
        </Svg>
      </Animated.View>
    </GestureDetector>
  );
}

