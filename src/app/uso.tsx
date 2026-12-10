import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { SectionLabel } from '@/components/list';
import { Ring } from '@/components/ring';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { UsageSheet } from '@/components/usage-sheet';
import { Pill } from '@/components/premium';
import { modelById } from '@/data/models';
import { dayKey } from '@/lib/calendar';
import { chatStats } from '@/lib/chat-stats';
import { current, thousands } from '@/lib/claude-usage';
import { useChat } from '@/store/chat';
import { useClaude } from '@/store/claude';
import { usePalette, useTheme } from '@/theme/use-palette';

const WEEK = 7 * 86_400_000;
const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Cuánto se usa el Taller (Claude Code) y los modelos del teléfono. */
export default function Uso() {
  const pal = usePalette();
  const theme = useTheme();
  const conversations = useChat((s) => s.conversations);
  const { limits, days, spent } = useClaude();
  const [detail, setDetail] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now - (6 - i) * 86_400_000);
    return { letter: LETTERS[date.getDay()]!, ...(days[dayKey(date)] ?? { turns: 0, cost: 0 }) };
  });
  const most = Math.max(1, ...week.map((d) => d.turns));
  const weekCost = week.reduce((n, d) => n + d.cost, 0);
  const total = Object.values(spent).reduce((n, s) => ({ read: n.read + s.read, written: n.written + s.written }), { read: 0, written: 0 });
  const local = chatStats(conversations, now - WEEK);
  const five = current(limits?.fiveHour, now);
  const seven = current(limits?.week, now);
  const bar = (key: string, percent: number, label: string) => (
    <View key={key} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={13} numberOfLines={1} style={{ flex: 1 }}>{label}</T>
        <T size={13} weight="semibold">{`${percent} %`}</T>
      </View>
      <View style={{ height: 7, borderRadius: 4, backgroundColor: pal.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${percent}%`, height: '100%', backgroundColor: theme.colors[1] }} />
      </View>
    </View>
  );

  return (
    <Screen>
      <BackHeader title="Uso" subtitle="Los últimos 7 días" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <SectionLabel>Taller (Claude Code)</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 96 }}>
            {week.map((d, i) => (
              <View key={i} style={{ alignItems: 'center', gap: 4 }}>
                <View style={{ width: 22, height: Math.max(3, (70 * d.turns) / most), borderRadius: 7, backgroundColor: d.turns ? theme.colors[1] : pal.surface2 }} />
                <T size={10} tone="muted">{d.letter}</T>
              </View>
            ))}
          </View>
          <T size={12} tone="muted">{`${week.reduce((n, d) => n + d.turns, 0)} respuestas · US$${weekCost.toFixed(2).replace('.', ',')} en la semana · ${thousands(total.read + total.written)} tokens en total`}</T>
        </Glass>
        {limits ? (
          <Glass raised style={{ borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {five ? <Ring percent={five.percent} size={56} stroke={6} color={theme.colors[1]} label /> : null}
            {seven ? <Ring percent={seven.percent} size={56} stroke={6} color={theme.colors[0]} label /> : null}
            <View style={{ flex: 1, gap: 4 }}>
              <T size={13} weight="semibold">5 horas y semana</T>
              <View style={{ flexDirection: 'row' }}>
                <Pill small label="Ver detalle" onPress={() => setDetail(true)} />
              </View>
            </View>
          </Glass>
        ) : (
          <T size={12} tone="muted">El uso de tu plan aparece después del primer mensaje en el Taller.</T>
        )}
        <SectionLabel>Chat del teléfono</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 14, gap: 10 }}>
          <T size={13} tone="muted">{local.answers ? `${local.answers} ${local.answers === 1 ? 'respuesta' : 'respuestas'}${local.speed ? ` · ${local.speed.toFixed(1).replace('.', ',')} tok/s de media` : ''}` : 'Sin respuestas esta semana.'}</T>
          {local.byModel.slice(0, 5).map(([id, count]) => bar(id, Math.round((100 * count) / local.answers), modelById(id).name))}
        </Glass>
      </ScrollView>
      <UsageSheet open={detail} onClose={() => setDetail(false)} limits={limits} />
    </Screen>
  );
}
