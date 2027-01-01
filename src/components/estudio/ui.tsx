/** Piezas visuales del Estudio: anillo y barra de avance, insignia de área, tema marcable. */
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import { T } from '@/components/text';
import { Icon } from '@/components/icons';
import type { Area } from '@/lib/estudio-progreso';
import { usePalette, useTheme } from '@/theme/use-palette';

export function ProgressRing({ pct, size = 84, stroke = 9, label, sub }: { pct: number; size?: number; stroke?: number; label: string; sub?: string }) {
  const theme = useTheme();
  const pal = usePalette();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${label}, ${clamped}%`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.colors[0]} />
            <Stop offset="1" stopColor={theme.colors[theme.colors.length - 1]} />
          </SvgGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={pal.surface2} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth={stroke} strokeLinecap="round" fill="none" strokeDasharray={`${(c * clamped) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {/* Con letra muy grande el texto se encoge para caber dentro del anillo en vez de partirse («0/4 8», «leccion es»). */}
      <T weight="bold" size={size > 70 ? 20 : 14} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ maxWidth: size - stroke * 2 - 4, textAlign: 'center' }}>{label}</T>
      {sub ? <T size={10} tone="muted" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ maxWidth: size - stroke * 2 - 4, textAlign: 'center' }}>{sub}</T> : null}
    </View>
  );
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
