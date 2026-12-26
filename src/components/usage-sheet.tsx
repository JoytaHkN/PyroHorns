/** Detalle del uso del plan de Claude: ventana de 5 horas y semana. */
import { View } from 'react-native';
import { current, resetText, type Limits, type LimitWindow } from '@/lib/claude-usage';
import { legibleOn } from '@/theme/contrast';
import { useTheme, usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { ringColor } from './ring';
import { Sheet } from './sheet';
import { T } from './text';

function Window({ label, window }: { label: string; window: LimitWindow }) {
  const theme = useTheme();
  const pal = usePalette();
  const color = ringColor(window.percent, theme.colors[1]);
  return (
    <Glass raised style={{ borderRadius: 18, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T weight="semibold">{label}</T>
        <T weight="bold" style={{ color: legibleOn(color, pal.bg) }}>{`${window.percent} %`}</T>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${window.percent}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />
      </View>
      <T size={12} tone="muted">{resetText(window.resetsAt, Date.now()) || 'Ventana reiniciada'}</T>
    </Glass>
  );
}

export function UsageSheet({ open, onClose, limits }: { open: boolean; onClose: () => void; limits: Limits | null }) {
  const five = current(limits?.fiveHour, Date.now());
  const week = current(limits?.week, Date.now());
  return (
    <Sheet open={open} onClose={onClose}>
      <View style={{ gap: 10, paddingBottom: 8 }}>
        <T weight="bold" size={17}>Uso de tu plan de Claude</T>
        {five ? <Window label="Ventana de 5 horas" window={five} /> : null}
        {week ? <Window label="Semana" window={week} /> : null}
        {!five && !week ? <T size={13} tone="muted">Claude todavía no lo informó. Envíale un mensaje y aparecerá aquí.</T> : null}
        {limits ? <T size={11} tone="muted">{`Actualizado a las ${new Date(limits.at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}. Se renueva con cada respuesta.`}</T> : null}
      </View>
    </Sheet>
  );
}
