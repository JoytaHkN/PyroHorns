/** Avisos de Finanzas: anotar al final del día, revisar saldos y vencimientos de préstamos. */
import { View } from 'react-native';
import { SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { parseTime } from '@/lib/automations';
import { syncNotices } from '@/lib/finanzas-avisos';
import { useFinanzas } from '@/store/finanzas';
import { useState } from 'react';
import { Alert } from '@/components/dialog';
import { TextField } from './ui';

export function Avisos() {
  const f = useFinanzas();
  const [nudge, setNudge] = useState(f.nudgeTime);
  const [check, setCheck] = useState(f.checkTime);
  const change = (patch: Parameters<typeof f.set>[0]) => {
    f.set(patch);
    syncNotices();
  };
  const saveTimes = () => {
    if (!parseTime(nudge) || !parseTime(check)) return Alert.alert('Hora no válida', 'Escríbela como 21:00 o 9:30.');
    change({ nudgeTime: nudge.trim(), checkTime: check.trim() });
  };
  return (
    <View style={{ gap: 10 }}>
      <SectionLabel>Avisos</SectionLabel>
      <T size={12} tone="muted">Cada aviso se actualiza solo cuando anotas algo, y desaparece si ya no hace falta.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label={f.eveningNudge ? '✓ Anotar al final del día' : 'Anotar al final del día'} soft={!f.eveningNudge} onPress={() => change({ eveningNudge: !f.eveningNudge })} />
        <Chip label={f.balanceCheck ? '✓ Revisar saldos' : 'Revisar saldos'} soft={!f.balanceCheck} onPress={() => change({ balanceCheck: !f.balanceCheck })} />
        <Chip label={f.dueReminders ? '✓ Vencimientos' : 'Vencimientos'} soft={!f.dueReminders} onPress={() => change({ dueReminders: !f.dueReminders })} />
      </View>
      <TextField value={nudge} onChange={setNudge} label="Hora del aviso de anotar" placeholder="21:00" />
      <TextField value={check} onChange={setCheck} label="Hora de la revisión de saldos" placeholder="9:00" />
      <View style={{ flexDirection: 'row' }}>
        <Pill small label="Guardar horas" onPress={saveTimes} />
      </View>
    </View>
  );
}
