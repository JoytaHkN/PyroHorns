import { View } from 'react-native';
import { Chip } from '@/components/premium';
import { parseDay, parseTime } from '@/lib/events';

const pad = (n: number) => String(n).padStart(2, '0');
const DAY = 86_400_000;
const fmtDay = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const fmtTime = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

/** Atajos para elegir el día sin escribirlo: el teclado numérico de Android no trae «/». */
export function DiaRapido({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const current = parseDay(value, now) ?? today;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <Chip label="‹ Día antes" soft onPress={() => onChange(fmtDay(current - DAY))} />
      <Chip label="Hoy" soft onPress={() => onChange(fmtDay(today))} />
      <Chip label="Mañana" soft onPress={() => onChange(fmtDay(today + DAY))} />
      <Chip label="En una semana" soft onPress={() => onChange(fmtDay(today + 7 * DAY))} />
      <Chip label="Día después ›" soft onPress={() => onChange(fmtDay(current + DAY))} />
    </View>
  );
}

/** Atajos de hora: media hora antes o después y las horas más usadas. */
export function HoraRapida({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const current = parseTime(value) ?? 9 * 60;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <Chip label="‹ 30 min" soft onPress={() => onChange(fmtTime(current - 30))} />
      {[9, 12, 18].map((h) => (
        <Chip key={h} label={`${pad(h)}:00`} soft onPress={() => onChange(`${pad(h)}:00`)} />
      ))}
      <Chip label="30 min ›" soft onPress={() => onChange(fmtTime(current + 30))} />
    </View>
  );
}
