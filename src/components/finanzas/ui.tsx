/** Piezas comunes de Finanzas: monto con «ocultar saldos», campo de monto con calculadora, pestañas y el punto de color de cada cuenta. */
import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { calculate, groupDigits } from '@/lib/calc';
import { pesos } from '@/lib/finanzas';
import { useFinanzas } from '@/store/finanzas';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

/** Colores de las cuentas, en el orden en que se crean. */
export const ACCOUNT_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316'];
export const colorOf = (index: number) => ACCOUNT_COLORS[index % ACCOUNT_COLORS.length]!;

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

/** Un monto en pesos; con «ocultar saldos» se ven puntos (el ojo del inicio los muestra mientras sigues en la pantalla). */
export function Money({ value, revealed, ...rest }: { value: number; revealed?: boolean; size?: number; weight?: 'regular' | 'semibold' | 'bold'; tone?: 'text' | 'muted' | 'ink' }) {
  const hide = useFinanzas((s) => s.hide) && !revealed;
  return <T {...rest}>{hide ? '••••••' : pesos(value)}</T>;
}

/** Pestañas de arriba: una fila de píldoras. */
export function Tabs<K extends string>({ items, value, onChange }: { items: { id: K; label: string }[]; value: K; onChange: (id: K) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {items.map((t) => (
        <View key={t.id} style={{ flex: 1 }}>
          <Chip label={t.label} soft={value !== t.id} onPress={() => onChange(t.id)} />
        </View>
      ))}
    </View>
  );
}

/**
 * Campo de monto con calculadora (como la de Tally): se escribe «12000+4500» o «3×2750» y debajo se ve el resultado. Agrupa los
 * miles mientras escribes un número solo.
 */
export function AmountField({ value, onChange, placeholder = 'Monto en pesos', autoFocus = false, label }: { value: string; onChange: (text: string) => void; placeholder?: string; autoFocus?: boolean; label?: string }) {
  const pal = usePalette();
  const result = /[+\-×x*÷/()]/.test(value.replace(/^-/, '')) ? calculate(value) : null;
  return (
    <View style={{ gap: 4 }}>
      {label ? <T size={12} tone="muted">{label}</T> : null}
      <TextInput
        value={value}
        onChangeText={(t) => onChange(groupDigits(t))}
        keyboardType="numbers-and-punctuation"
        placeholder={placeholder}
        placeholderTextColor={pal.muted}
        accessibilityLabel={label ?? placeholder}
        autoFocus={autoFocus}
        style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui, fontSize: 24 }}
      />
      {result !== null ? <T size={13} tone="muted">{`= ${pesos(result)}`}</T> : null}
    </View>
  );
}

export function TextField({ value, onChange, placeholder, label, ...rest }: { value: string; onChange: (text: string) => void; placeholder: string; label?: string; multiline?: boolean }) {
  const pal = usePalette();
  return (
    <View style={{ gap: 4 }}>
      {label ? <T size={12} tone="muted">{label}</T> : null}
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={pal.muted}
        accessibilityLabel={label ?? placeholder}
        style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui, fontSize: 15 }}
        {...rest}
      />
    </View>
  );
}

/** Tarjeta con un título y un contenido. */
export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
      {title ? <T weight="semibold">{title}</T> : null}
      {children}
    </Glass>
  );
}

/** Lista de opciones para elegir una (cuentas, categorías…). */
export function Choice<K extends string>({ items, value, onChange, none }: { items: { id: K; label: string; color?: string }[]; value: K | ''; onChange: (id: K | '') => void; none?: string }) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {none ? <Chip label={none} soft={value !== ''} onPress={() => onChange('')} /> : null}
      {items.map((i) => (
        <Pressable key={i.id} onPress={() => onChange(i.id)} accessibilityRole="button" accessibilityLabel={i.label} accessibilityState={{ selected: value === i.id }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: value === i.id ? pal.ink : pal.line, paddingHorizontal: 12, paddingVertical: 7 }}>
          {i.color ? <Dot color={i.color} /> : null}
          <T size={13} weight={value === i.id ? 'semibold' : 'regular'}>{i.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Hook pequeño para un valor local de un formulario. */
export function useForm<T extends object>(initial: T): [T, (patch: Partial<T>) => void] {
  const [value, setValue] = useState(initial);
  return [value, (patch) => setValue((v) => ({ ...v, ...patch }))];
}
