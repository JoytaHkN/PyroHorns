/**
 * Piezas del estilo premium (pedido del usuario, 2026-12-02): vidrio satinado como el orbe, relieve suave y el degradado fuego
 * solo en lo principal. Las pantallas nuevas se hacen con estas piezas y con `Glass`, `Group` e `Item`: nada de campos ni botones
 * sueltos con el aspecto por defecto.
 */
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { Glass, useGlass } from '@/components/glass';
import { Icon, IconTile, type IconName } from '@/components/icons';
import { T } from '@/components/text';
import { fonts, plasma } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

/** Botón en píldora: `primary` lleva el degradado fuego; los demás, vidrio. */
export function Pill({
  label,
  icon,
  onPress,
  primary,
  danger,
  disabled,
  small,
}: {
  label: string;
  icon?: IconName;
  onPress?: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const glass = useGlass();
  const pal = usePalette();
  const color = primary ? plasma.onPlasma : danger ? '#E5484D' : pal.text;
  const pad = small ? { paddingVertical: 8, paddingHorizontal: 14 } : { paddingVertical: 12, paddingHorizontal: 20 };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <View
        style={{
          borderRadius: 999,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: primary ? 'rgba(255,255,255,0.35)' : glass.border,
          borderTopColor: primary ? 'rgba(255,255,255,0.6)' : glass.shine,
          backgroundColor: primary ? undefined : glass.chip,
          boxShadow: primary ? '0 6px 18px rgba(255,90,60,0.35)' : '0 2px 8px rgba(0,0,0,0.12)',
        }}
      >
        {primary ? <LinearGradient colors={plasma.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, ...pad }}>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={color} /> : null}
          <T weight="semibold" size={small ? 13 : 15} style={{ color }}>
            {label}
          </T>
        </View>
      </View>
    </Pressable>
  );
}

/** Campo sobre una tarjeta de vidrio, con su rótulo. `big` es el estilo de título (grande, sin marco visible). */
export function GlassInput({
  label,
  big,
  minHeight,
  ...rest
}: TextInputProps & { label?: string; big?: boolean; minHeight?: number }) {
  const pal = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <T weight="semibold" size={11} tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1, marginLeft: 4 }}>
          {label}
        </T>
      ) : null}
      <Glass raised style={{ borderRadius: big ? 24 : 18 }}>
        <TextInput
          {...rest}
          placeholderTextColor={pal.muted}
          selectionColor={plasma.p2}
          style={[
            {
              color: pal.text,
              fontFamily: big ? fonts.uiBold : fonts.ui,
              fontSize: big ? 24 : 16,
              lineHeight: big ? 32 : 23,
              paddingHorizontal: 16,
              paddingVertical: big ? 14 : 12,
              minHeight: minHeight ?? (rest.multiline ? 120 : undefined),
              textAlignVertical: rest.multiline ? 'top' : 'center',
            },
          ]}
        />
      </Glass>
    </View>
  );
}

/** Buscador: píldora de vidrio con lupa. */
export function SearchBar({ value, onChangeText, placeholder }: { value: string; onChangeText: (t: string) => void; placeholder: string }) {
  const pal = usePalette();
  return (
    <Glass raised style={{ borderRadius: 999, flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
        <Icon name="search" size={18} color={pal.muted} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={pal.muted}
          selectionColor={plasma.p2}
          accessibilityLabel={placeholder}
          style={{ flex: 1, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 12 }}
        />
      </View>
    </Glass>
  );
}

/** Chip de vidrio (enlaces, carpetas, rutas). */
export function Chip({ label, icon, onPress, soft }: { label: string; icon?: IconName; onPress?: () => void; soft?: boolean }) {
  const glass = useGlass();
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={label} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: glass.border,
          borderTopColor: glass.shine,
          backgroundColor: soft ? 'transparent' : glass.chip,
          paddingVertical: 7,
          paddingHorizontal: 12,
        }}
      >
        {icon ? <Icon name={icon} size={14} color={pal.muted} /> : null}
        <T size={13} weight="medium" numberOfLines={1} style={{ maxWidth: 220 }}>
          {label}
        </T>
      </View>
    </Pressable>
  );
}

/** Estado vacío con icono y una llamada a la acción. */
export function EmptyState({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) {
  return (
    <Glass raised style={{ borderRadius: 26 }}>
      <View style={{ alignItems: 'center', gap: 10, padding: 24 }}>
        <IconTile name={icon} size={52} />
        <T weight="bold" size={17}>
          {title}
        </T>
        <T size={13} tone="muted" style={{ textAlign: 'center' }}>
          {text}
        </T>
        {children}
      </View>
    </Glass>
  );
}

/** Cabecera de sección con un rótulo y, a la derecha, lo que haga falta. */
export function SectionRow({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
      <T weight="semibold" size={12} tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1 }}>
        {title}
      </T>
      {right}
    </View>
  );
}

/** Acceso rápido cuadrado (como el Centro de control de Apple): pieza de cristal con icono y nombre. */
export function QuickTile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <Glass raised style={{ borderRadius: 22, paddingVertical: 14, alignItems: 'center', gap: 8 }}>
        <IconTile name={icon} size={40} />
        <T size={12} weight="semibold" numberOfLines={1}>
          {label}
        </T>
      </Glass>
    </Pressable>
  );
}

