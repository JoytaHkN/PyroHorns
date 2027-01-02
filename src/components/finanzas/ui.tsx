/** Piezas comunes de Finanzas: monto con «ocultar saldos», campo de monto con calculadora, pestañas y el punto de color de cada cuenta. */
import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { TiraDeslizable } from '@/components/tira-deslizable';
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
  // Una sola línea que se achica si el monto es enorme, para que no desborde su anillo ni tape lo de al lado.
  return <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} {...rest}>{hide ? '••••••' : pesos(value)}</T>;
}

/** Pestañas de arriba: una fila de píldoras. Con `scroll` cada una toma el ancho de su texto (se lee completo) y la fila se desliza. */
export function Tabs<K extends string>({ items, value, onChange, scroll = false }: { items: { id: K; label: string }[]; value: K; onChange: (id: K) => void; scroll?: boolean }) {
  if (scroll) {
    return (
      <TiraDeslizable titulo="Sección">
        {items.map((t) => (
          <Chip key={t.id} label={t.label} soft={value !== t.id} onPress={() => onChange(t.id)} />
        ))}
      </TiraDeslizable>
    );
  }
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

/** Una sección que se abre y se cierra: su título con emoji y, cerrada, lo que está elegido (para no tener que abrirla). */
export function Fold({ emoji, title, summary, children, open: initial = false }: { emoji: string; title: string; summary?: string | undefined; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  const pal = usePalette();
  return (
    <Glass raised style={{ borderRadius: 20, padding: 0, overflow: 'hidden' }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <T size={22}>{emoji}</T>
        <View style={{ flex: 1 }}>
          <T weight="semibold">{title}</T>
          {summary && !open ? <T size={12} tone="muted" numberOfLines={2}>{summary}</T> : null}
        </View>
        <T size={14} style={{ color: pal.muted }}>{open ? '▾' : '▸'}</T>
      </Pressable>
      {open ? <View style={{ gap: 10, paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View> : null}
    </Glass>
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
        keyboardType="numeric"
        maxLength={30}
        placeholder={placeholder}
        placeholderTextColor={pal.muted}
        accessibilityLabel={label ?? placeholder}
        autoFocus={autoFocus}
        style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui, fontSize: 24 }}
      />
      {/* El teclado numérico de Android no trae + − × ÷ ( ): van como botones para poder hacer cuentas. */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {([['+', 'Más'], ['−', 'Menos'], ['×', 'Por'], ['÷', 'Dividido']] as const).map(([op, name]) => (
          <Pressable key={op} onPress={() => onChange(`${value}${op}`)} accessibilityRole="button" accessibilityLabel={name} hitSlop={4} style={{ minWidth: 48, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: pal.line }}>
            <T size={18} weight="semibold">{op}</T>
          </Pressable>
        ))}
      </View>
      {result !== null ? <T size={13} tone="muted">{`= ${pesos(result)}`}</T> : null}
    </View>
  );
}

export function TextField({ value, onChange, placeholder, label, ...rest }: { value: string; onChange: (text: string) => void; placeholder: string; label?: string; multiline?: boolean; secureTextEntry?: boolean; autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'; autoCorrect?: boolean; keyboardType?: 'default' | 'numbers-and-punctuation' }) {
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
        <Pressable hitSlop={8} key={i.id} onPress={() => onChange(i.id)} accessibilityRole="button" accessibilityLabel={i.label} accessibilityState={{ selected: value === i.id }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: value === i.id ? pal.ink : pal.line, paddingHorizontal: 12, paddingVertical: 7 }}>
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
