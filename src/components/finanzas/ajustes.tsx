/** Ajustes de Finanzas, en secciones que se abren: mi mes, inicio y dona, vibración. */
import { useState } from 'react';
import { View } from 'react-native';
import { Chip } from '@/components/premium';
import { T } from '@/components/text';
import { finTap } from '@/lib/finanzas-haptic';
import { payMonth } from '@/lib/resumen';
import { useFinanzas } from '@/store/finanzas';
import { Fold, TextField } from './ui';

const row = { flexDirection: 'row', gap: 6, flexWrap: 'wrap' } as const;

export function Ajustes() {
  const f = useFinanzas();
  const [day, setDay] = useState(String(f.payDay));
  const period = payMonth(new Date(), f.payDay);
  const setPay = (n: number) => {
    const v = Math.min(31, Math.max(1, Math.round(n)));
    f.set({ payDay: v });
    setDay(String(v));
  };
  const home = { dia: 'Hoy', mes: 'Este mes', anio: 'Este año' }[f.homeSpan];
  const center = { gastado: 'lo gastado', queda: 'lo que queda', entro: 'lo que entró' }[f.donutCenter];
  return (
    <View style={{ gap: 8 }}>
      <Fold emoji="📅" title="Mi mes" summary={f.payDay === 1 ? 'Mes calendario' : `Empieza el día ${f.payDay} · ${period.label}`}>
        <T size={12} tone="muted">El día que me pagan: desde ahí cuenta mi mes</T>
        <View style={row}>
          {[1, 5, 10, 15, 19, 20, 25, 28, 30, 31].map((n) => (
            <Chip key={n} label={n === 1 ? '1 (mes calendario)' : String(n)} soft={f.payDay !== n} onPress={() => setPay(n)} />
          ))}
        </View>
        <TextField value={day} onChange={(t) => (setDay(t.replace(/\D/g, '').slice(0, 2)), t && Number(t) >= 1 && Number(t) <= 31 ? f.set({ payDay: Number(t) }) : undefined)} label="Otro día (1 a 31)" placeholder="25" />
        <T size={12}>{`Ahora estás en: ${period.label}. Los resúmenes, avisos, presupuestos y la actualización usan este período. Si el mes es corto (30 o 31 en febrero), cuenta hasta su último día.`}</T>
        <T size={12} tone="muted">Qué períodos busca «Obtener» a mano</T>
        <View style={row}>
          {([['actual', 'El actual'], ['anterior', 'El anterior'], ['ambos', 'Los dos']] as const).map(([id, label]) => (
            <Chip key={id} label={label} soft={f.fetchSpan !== id} onPress={() => f.set({ fetchSpan: id })} />
          ))}
        </View>
      </Fold>
      <Fold emoji="🏠" title="Inicio y gráfico" summary={`Abre en «${home}» · centro de la dona: ${center}`}>
        <T size={12} tone="muted">El inicio se abre con</T>
        <View style={row}>
          {([['dia', 'Hoy'], ['mes', 'Este mes'], ['anio', 'Este año']] as const).map(([id, label]) => (
            <Chip key={id} label={label} soft={f.homeSpan !== id} onPress={() => f.set({ homeSpan: id })} />
          ))}
        </View>
        <T size={12} tone="muted">El centro de la dona muestra</T>
        <View style={row}>
          {([['gastado', 'Lo gastado'], ['queda', 'Lo que queda'], ['entro', 'Lo que entró']] as const).map(([id, label]) => (
            <Chip key={id} label={label} soft={f.donutCenter !== id} onPress={() => f.set({ donutCenter: id })} />
          ))}
        </View>
      </Fold>
      <Fold emoji="📳" title="Vibración" summary={f.haptics ? `Activada · ${f.hapticStrength}` : 'Desactivada'}>
        <View style={row}>
          <Chip label={f.haptics ? '✓ Activada' : 'Desactivada'} soft={!f.haptics} onPress={() => f.set({ haptics: !f.haptics })} />
          {f.haptics
            ? (['suave', 'normal', 'fuerte'] as const).map((s) => (
                <Chip key={s} label={s[0]!.toUpperCase() + s.slice(1)} soft={f.hapticStrength !== s} onPress={() => (f.set({ hapticStrength: s }), setTimeout(finTap, 50))} />
              ))
            : null}
        </View>
      </Fold>
    </View>
  );
}
