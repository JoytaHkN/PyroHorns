/** Ajustes de Finanzas: con qué se abre el inicio, qué muestra la dona y la vibración. */
import { View } from 'react-native';
import { SectionLabel } from '@/components/list';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { finTap } from '@/lib/finanzas-haptic';
import { useFinanzas } from '@/store/finanzas';

export function Ajustes() {
  const f = useFinanzas();
  return (
    <View style={{ gap: 10 }}>
      <SectionLabel>Ajustes</SectionLabel>
      <T size={12} tone="muted">El inicio se abre con</T>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {([['dia', 'Hoy'], ['mes', 'Este mes'], ['anio', 'Este año']] as const).map(([id, label]) => (
          <Chip key={id} label={label} soft={f.homeSpan !== id} onPress={() => f.set({ homeSpan: id })} />
        ))}
      </View>
      <T size={12} tone="muted">El centro de la dona muestra</T>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {([['gastado', 'Lo gastado'], ['queda', 'Lo que queda'], ['entro', 'Lo que entró']] as const).map(([id, label]) => (
          <Chip key={id} label={label} soft={f.donutCenter !== id} onPress={() => f.set({ donutCenter: id })} />
        ))}
      </View>
      <T size={12} tone="muted">Vibración</T>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Chip label={f.haptics ? '✓ Activada' : 'Desactivada'} soft={!f.haptics} onPress={() => f.set({ haptics: !f.haptics })} />
        {f.haptics
          ? (['suave', 'normal', 'fuerte'] as const).map((s) => (
              <Chip key={s} label={s[0]!.toUpperCase() + s.slice(1)} soft={f.hapticStrength !== s} onPress={() => (f.set({ hapticStrength: s }), setTimeout(finTap, 50))} />
            ))
          : null}
      </View>
    </View>
  );
}
