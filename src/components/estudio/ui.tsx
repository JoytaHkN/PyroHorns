/** Piezas visuales del Estudio: anillo y barra de avance, insignia de área, tema marcable. */
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { T } from '@/components/text';
import { Icon } from '@/components/icons';
import type { Area } from '@/lib/estudio-progreso';
import { usePalette } from '@/theme/use-palette';
import { AnilloMeta } from '../meta-viva';

export function ProgressRing({ pct, size = 84, stroke = 9, label, sub }: { pct: number; size?: number; stroke?: number; label: string; sub?: string }) {
  // P097 (capa 5): el anillo se dibuja al entrar y, al llegar al 100 %, da un latido y muestra ✓.
  return <AnilloMeta percent={pct} size={size} stroke={stroke} label={label} sub={sub} />;
}

export function Bar({ pct, colors }: { pct: number; colors: readonly [string, string, ...string[]] }) {
  const pal = usePalette();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: pal.surface2, overflow: 'hidden' }}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 6, width: `${Math.max(pct > 0 ? 4 : 0, Math.min(100, pct))}%`, borderRadius: 3 }} />
    </View>
  );
}

/** Cuadrito de color con el icono del área de la asignatura. */
export function AreaBadge({ area, size = 40 }: { area: Area; size?: number }) {
  return (
    <LinearGradient colors={area.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: 'center', justifyContent: 'center', boxShadow: `0 4px 12px ${area.colors[1]}55` } as object}>
      <T size={size * 0.5}>{area.emoji}</T>
    </LinearGradient>
  );
}

/** Un tema de la asignatura que se marca al entenderlo. */
export function TopicRow({ text, done, color, onToggle }: { text: string; done: boolean; color: string; onToggle: () => void }) {
  const pal = usePalette();
  return (
    <Pressable hitSlop={8} onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: done ? color : pal.line, backgroundColor: done ? color : 'transparent' }}>
        {done ? <Icon name="check" size={13} color="#fff" strokeWidth={3} /> : null}
      </View>
      <T size={13} style={{ flex: 1, opacity: done ? 0.6 : 1, textDecorationLine: done ? 'line-through' : 'none' }}>{text}</T>
    </Pressable>
  );
}
