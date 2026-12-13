/** Ajustes de Finanzas: con qué se abre el inicio, qué muestra la dona y la vibración. */
import { View } from 'react-native';
import { SectionLabel } from '@/components/list';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { finTap } from '@/lib/finanzas-haptic';
import { TextField } from './ui';
import { payMonth } from '@/lib/resumen';
import { useFinanzas } from '@/store/finanzas';
import { useState } from 'react';

export function Ajustes() {
  const f = useFinanzas();
  const [day, setDay] = useState(String(f.payDay));
  const period = payMonth(new Date(), f.payDay);
  const setPay = (n: number) => {
    const v = Math.min(31, Math.max(1, Math.round(n)));
    f.set({ payDay: v });
    setDay(String(v));
  };
  return (
    <View style={{ gap: 10 }}>
      <SectionLabel>Ajustes</SectionLabel>
      <T size={12} tone="muted">Mi mes empieza el día (el día que me pagan)</T>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {[1, 5, 10, 15, 19, 20, 25, 28, 30, 31].map((n) => (
          <Chip key={n} label={n === 1 ? '1 (mes calendario)' : String(n)} soft={f.payDay !== n} onPress={() => setPay(n)} />
        ))}
      </View>
      <TextField value={day} onChange={(t) => (setDay(t.replace(/\D/g, '').slice(0, 2)), t && Number(t) >= 1 && Number(t) <= 31 ? f.set({ payDay: Number(t) }) : undefined)} label="Otro día (1 a 31)" placeholder="25" />
      <T size={12}>{`Ahora estás en: ${period.label}. Los resúmenes, avisos, presupuestos y «Obtener» usan este período. Si el mes es corto (30 o 31 en febrero), cuenta hasta su último día.`}</T>
      <T size={12} tone="muted">Qué períodos busca «Obtener» (Claude, Codex, ChatGPT, Gemini)</T>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {([['actual', 'El actual'], ['anterior', 'El anterior'], ['ambos', 'Los dos']] as const).map(([id, label]) => (
          <Chip key={id} label={label} soft={f.fetchSpan !== id} onPress={() => f.set({ fetchSpan: id })} />
        ))}
      </View>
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
