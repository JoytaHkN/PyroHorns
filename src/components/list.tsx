import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { Icon, IconTile, type IconName } from './icons';
import { PlasmaGradient } from './plasma';
import { T } from './text';
import { BarraViva } from './vivo';

export function SectionLabel({ children }: { children: string }) {
  return (
    <T weight="semibold" size={12} tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1.6, marginTop: 22, marginBottom: 2, marginLeft: 8 }}>
      {children}
    </T>
  );
}

export function Group({ children }: { children: ReactNode }) {
  return (
    <Glass raised style={{ borderRadius: 26 }}>
      {children}
    </Glass>
  );
}

interface ItemProps {
  icon: IconName;
  /** Baldosa propia en lugar del icono (P91: el logo del modelo). */
  tile?: ReactNode;
  title: string;
  subtitle?: string;
  end?: ReactNode;
  children?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  first?: boolean;
}

export function Item({ icon, tile, title, subtitle, end, children, onPress, onLongPress, first }: ItemProps) {
  const pal = usePalette();
  // Fila con interruptor: el lector de pantalla anuncia la fila («Tema oscuro, interruptor, activado»), no un «on» suelto.
  const endProps = isValidElement(end) ? (end.props as { isSelected?: unknown; onSelectedChange?: (v: boolean) => void }) : null;
  const isSwitch = !!endProps && typeof endProps.isSelected === 'boolean';
  const press = onPress ?? (isSwitch ? () => endProps?.onSelectedChange?.(!endProps.isSelected) : undefined);
  return (
    <Pressable
      onPress={press}
      onLongPress={onLongPress}
      disabled={!press && !onLongPress}
      accessibilityRole={isSwitch ? 'switch' : press ? 'button' : undefined}
      accessibilityState={isSwitch ? { checked: !!endProps?.isSelected } : undefined}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: pressed ? pal.surface2 : 'transparent',
      })}
    >
      {/* Separador que empieza tras el icono, como en los Ajustes de Apple. */}
      {first ? null : <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 66, right: 0, height: 1, backgroundColor: pal.line }} />}
      {tile ?? <IconTile name={icon} />}
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T weight="semibold" size={16} style={{ flex: 1 }}>
            {title}
          </T>
          <View style={{ flexShrink: 0 }} importantForAccessibility={isSwitch ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={isSwitch}>
            {/* P116: el interruptor interior no se anuncia aparte («on»): queda fuera y con el nombre de la fila por si una herramienta lo lee. */}
            {isSwitch && isValidElement(end)
              ? cloneElement(end as ReactElement<Record<string, unknown>>, { accessibilityLabel: title, importantForAccessibility: 'no', accessible: false })
              : (end ?? (press ? <Icon name="chevron" size={18} color={pal.muted} /> : null))}
          </View>
        </View>
        {subtitle ? (
          <T size={13} tone="muted">
            {subtitle}
          </T>
        ) : null}
        {children}
      </View>
    </Pressable>
  );
}

/** Menú desplegable: la cabecera se toca para ver u ocultar su contenido (P33). */
export function Collapsible({
  title,
  detail,
  open,
  onToggle,
  children,
  tile,
}: {
  title: string;
  detail?: string;
  /** Baldosa a la izquierda (P91: filas grandes como en Ajustes). */
  tile?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const pal = usePalette();
  return (
    <Glass style={{ borderRadius: 16 }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: tile ? 12 : 8,
          paddingHorizontal: 12,
          paddingVertical: tile ? 12 : 10,
          backgroundColor: pressed ? pal.surface2 : 'transparent',
        })}
      >
        {tile}
        <View style={{ flex: 1, gap: 2 }}>
          <T size={tile ? 15 : 14} weight="semibold">
            {title}
          </T>
          {detail ? (
            <T size={11} tone="muted">
              {detail}
            </T>
          ) : null}
        </View>
        <T size={16} tone="muted">
          {open ? '▾' : '▸'}
        </T>
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 10, paddingBottom: 10, gap: 8 }}>{children}</View> : null}
    </Glass>
  );
}

/** Etiqueta con degradado Plasma ("Activo", "Nuevo"). */
export function PlasmaTag({ children }: { children: string }) {
  return (
    <PlasmaGradient style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      <T weight="semibold" size={12} tone="onPlasma">
        {children}
      </T>
    </PlasmaGradient>
  );
}

/** Barra de progreso de la app (descargas, importaciones…): se llena con suavidad hasta su valor (0 a 1). */
export function ProgressBar({ value }: { value: number }) {
  return <BarraViva percent={value * 100} alto={6} margenArriba={8} fill={(estilo) => <PlasmaGradient style={estilo as object} />} />;
}

/** Tarjeta grande pulsable (proyectos, importar). */
export function Card({ children, onPress, center }: { children: ReactNode; onPress?: () => void; center?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      <Glass raised style={{ flexDirection: 'row', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', gap: 14, padding: 18, borderRadius: 26 }}>
        {children}
      </Glass>
    </Pressable>
  );
}
