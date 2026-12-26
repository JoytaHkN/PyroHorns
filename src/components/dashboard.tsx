/** Componentes reutilizables para dashboards: KPI, barras, timeline, estado. */
import { type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Glass } from '@/components/glass';
import { T } from '@/components/text';
import { legibleOn } from '@/theme/contrast';
import { usePalette } from '@/theme/use-palette';

/** Tarjeta KPI con valor grande, label y delta opcional. */
export function MetricCard({ value, label, delta, color, style }: {
  value: string;
  label: string;
  delta?: string;
  color?: string;
  style?: ViewStyle;
}) {
  const pal = usePalette();
  return (
    <Glass style={{ borderRadius: 16, padding: 14, minWidth: 100, flex: 1, ...style }}>
      {/* Colores de estado (verde, ámbar…) ajustados para leerse también en modo claro. */}
      <T weight="mono" size={22} style={{ color: color ? legibleOn(color, pal.bg, 3) : pal.text }}>{value}</T>
      <T size={12} tone="muted" style={{ marginTop: 2 }}>{label}</T>
      {delta ? <T weight="mono" size={11} style={{ color: color ? legibleOn(color, pal.bg) : pal.muted, marginTop: 4 }}>{delta}</T> : null}
    </Glass>
  );
}

/** Fila de métricas con gap y wrap. */
export function MetricRow({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, ...style }}>
      {children}
    </View>
  );
}

/** Barra de progreso horizontal con label y porcentaje. */
export function ProgressRow({ label, value, max, color }: {
  label: string;
  value: number;
  max: number;
  color?: string;
}) {
  const pal = usePalette();
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <View style={{ gap: 4, paddingVertical: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={13} style={{ color: pal.text }}>{label}</T>
        <T weight="mono" size={12} style={{ color: pal.muted }}>{Math.round(pct * 100)}%</T>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: pal.surface2 }}>
        <View style={{ width: `${pct * 100}%` as unknown as number, height: 6, borderRadius: 3, backgroundColor: color ?? pal.ink }} />
      </View>
    </View>
  );
}

/** Barra horizontal simple (valor/total). */
export function BarSegment({ value, total, color, height = 8 }: {
  value: number;
  total: number;
  color: string;
  height?: number;
}) {
  const pal = usePalette();
  const pct = total > 0 ? Math.min(value / total, 1) : 0;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: pal.surface2, flex: 1 }}>
      <View style={{ width: `${pct * 100}%` as unknown as number, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/** Badge de estado (punto + texto). */
export function StatusBadge({ label, color }: { label: string; color: string }) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <T size={12} weight="semibold" style={{ color: legibleOn(color, pal.bg) }}>{label}</T>
    </View>
  );
}

/** Fila de timeline con línea vertical, punto y contenido. */
export function TimelineRow({ color, last, children }: {
  color: string;
  last?: boolean;
  children: ReactNode;
}) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', minHeight: 36 }}>
      <View style={{ width: 20, alignItems: 'center' }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginTop: 4 }} />
        {!last && <View style={{ width: 1, flex: 1, backgroundColor: pal.line, marginVertical: 2 }} />}
      </View>
      <View style={{ flex: 1, paddingLeft: 8, paddingBottom: last ? 0 : 8 }}>
        {children}
      </View>
    </View>
  );
}

/** Sección de dashboard con título y contenido dentro de Glass. */
export function DashboardSection({ title, children, style }: {
  title: string;
  children: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <Glass style={{ borderRadius: 18, padding: 16, ...style }}>
      <T weight="semibold" size={15} style={{ marginBottom: 10 }}>{title}</T>
      {children}
    </Glass>
  );
}
