/** Piezas chicas de los simuladores de «Aprender informática»: contador, opciones, campo y filas de resultado. */
import type { ReactNode } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { useGlass } from '@/components/glass';
import { T } from '@/components/text';
import { legibleOn } from '@/theme/contrast';
import { fonts } from '@/theme/tokens';
import { usePalette, useTheme } from '@/theme/use-palette';

import { TONES } from '@/lib/aprender/colores';

export { SERIES, TONES } from '@/lib/aprender/colores';

export function Stepper({ label, value, onChange, min, max, step = 1, format }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string }) {
  const glass = useGlass();
  const fix = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const button = (sign: 1 | -1) => (
    <Pressable
      onPress={() => onChange(fix(value + sign * step))}
      disabled={sign < 0 ? value <= min : value >= max}
      accessibilityRole="button"
      accessibilityLabel={`${sign < 0 ? 'Bajar' : 'Subir'} ${label}`}
      hitSlop={6}
      style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: glass.border, backgroundColor: glass.chip, opacity: (sign < 0 ? value <= min : value >= max) ? 0.35 : pressed ? 0.7 : 1 })}
    >
      <T size={18} weight="semibold">{sign < 0 ? '−' : '+'}</T>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <T size={13} tone="muted" style={{ flex: 1 }}>{label}</T>
      {button(-1)}
      <T size={15} weight="mono" style={{ minWidth: 58, textAlign: 'center' }} accessibilityLiveRegion="polite">
        {format ? format(value) : String(value)}
      </T>
      {button(1)}
    </View>
  );
}

export function Choice<K extends string | number>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const pal = usePalette();
  const glass = useGlass();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : glass.border, backgroundColor: on ? pal.surface2 : glass.chip, paddingHorizontal: 12, paddingVertical: 6 }}
          >
            <T size={12} weight={on ? 'semibold' : 'regular'}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, mono, ...rest }: TextInputProps & { label?: string; mono?: boolean }) {
  const pal = usePalette();
  const glass = useGlass();
  const accent = useTheme().colors[1];
  return (
    <View style={{ gap: 4 }}>
      {label ? <T size={11} tone="muted">{label}</T> : null}
      <TextInput
        autoCorrect={false}
        autoCapitalize="none"
        placeholderTextColor={pal.muted}
        selectionColor={accent}
        {...rest}
        style={{ color: pal.text, fontFamily: mono ? fonts.mono : fonts.ui, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: glass.border, backgroundColor: glass.chip, paddingHorizontal: 12, paddingVertical: 9 }}
      />
    </View>
  );
}

/** Un color de estado usado como texto: algo más oscuro en modo claro (o más claro en oscuro), lo justo para leerse. */
export function useLegible() {
  const bg = usePalette().bg;
  return (color: string) => legibleOn(color, bg);
}

/** Una fila «nombre … valor». */
export function Out({ label, value, tone, mono = true }: { label: string; value: string; tone?: keyof typeof TONES; mono?: boolean }) {
  const legible = useLegible();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
      <T size={12} tone="muted" style={{ flex: 1 }}>{label}</T>
      <T size={13} weight={mono ? 'mono' : 'semibold'} selectable style={[{ flexShrink: 1, textAlign: 'right' }, tone ? { color: legible(TONES[tone]) } : null]}>
        {value}
      </T>
    </View>
  );
}

export function Box({ children }: { children: ReactNode }) {
  const pal = usePalette();
  return <View style={{ borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 10, gap: 6 }}>{children}</View>;
}

/** Barra horizontal simple (0 a 1). */
export function Meter({ value, color }: { value: number; color?: string }) {
  const pal = usePalette();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.surface2, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, height: '100%', borderRadius: 4, backgroundColor: color ?? pal.ink }} />
    </View>
  );
}

export function Small({ children }: { children: string }) {
  return <T size={11} tone="muted">{children}</T>;
}
