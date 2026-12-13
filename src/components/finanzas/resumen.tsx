/** Resumen de gastos (como el de Tally): por día, semana, mes o año, con la dona, la comparación con el período anterior y las barras. */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Tile3D } from '@/components/icons';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { emojiFor, pesos } from '@/lib/finanzas';
import { bars, change, PERIODS, rangeOf, shift, spendingIn, type Period } from '@/lib/resumen';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { BarChart, Donut, categoryColor } from './donut';
import { Money } from './ui';

export function Resumen({ onShowHistory }: { onShowHistory: (category: string) => void }) {
  const records = useChat((s) => s.money);
  const hide = useFinanzas((s) => s.hide);
  const [period, setPeriod] = useState<Period>('mes');
  const [back, setBack] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const payDay = useFinanzas((f) => f.payDay);
  const anchor = shift(period, new Date(), -back, payDay);
  const range = rangeOf(period, anchor, payDay);
  const before = rangeOf(period, shift(period, anchor, -1, payDay), payDay);
  const now = useMemo(() => spendingIn(records, range.from, range.to), [records, range.from, range.to]);
  const prev = useMemo(() => spendingIn(records, before.from, before.to), [records, before.from, before.to]);
  const chart = useMemo(() => bars(records, period, anchor), [records, period, anchor.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  const delta = change(now.spent, prev.spent);
  const newest = (category: string) => records.filter((r): r is Extract<typeof r, { type: 'mov' }> => r.type === 'mov' && r.kind === 'gasto' && r.category === category && r.at >= range.from && r.at <= range.to).sort((a, b) => b.at - a.at).slice(0, 4);

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {PERIODS.map((p) => (
          <View key={p.id} style={{ flex: 1 }}>
            <Chip label={p.label} soft={period !== p.id} onPress={() => (setPeriod(p.id), setBack(0), setOpen(null))} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Chip label="‹" soft onPress={() => setBack((n) => n + 1)} />
        <T weight="semibold">{range.label}</T>
        <Chip label="›" soft onPress={back ? () => setBack((n) => n - 1) : undefined} />
      </View>
      <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
        <Donut data={now.byCategory}>
          <T size={11} tone="muted">Gastado</T>
          <Money value={now.spent} size={22} weight="bold" />
          {delta !== null ? <T size={11} tone="muted">{`${delta > 0 ? '▲' : delta < 0 ? '▼' : '='} ${Math.abs(delta)} % que ${period === 'dia' ? 'ayer' : period === 'semana' ? 'la semana anterior' : period === 'mes' ? 'el mes anterior' : 'el año anterior'}`}</T> : null}
        </Donut>
        <T size={12} tone="muted" style={{ textAlign: 'center' }}>{hide ? 'Entró ••••' : `Entró ${pesos(now.income)} · Antes se gastó ${pesos(prev.spent)}`}</T>
      </Glass>
      <Glass raised style={{ borderRadius: 20, padding: 14, gap: 6 }}>
        <T weight="semibold">{period === 'mes' ? 'Últimas 8 semanas' : period === 'anio' ? 'Los 12 meses' : 'Esta semana'}</T>
        <BarChart bars={chart} />
      </Glass>
      {now.byCategory.length ? (
        <Glass raised style={{ borderRadius: 24 }}>
          {now.byCategory.map(([category, value], i) => (
            <Pressable key={category} onPress={() => setOpen(open === category ? null : category)} accessibilityRole="button" accessibilityLabel={`${category}, ${pesos(value)}`} style={{ padding: 14, gap: 4, borderTopWidth: i ? 1 : 0, borderColor: 'rgba(128,128,128,0.2)' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Tile3D emoji={emojiFor(category)} size={32} />
                <View style={{ flex: 1 }}>
                  <T weight="semibold">{category}</T>
                  <T size={11} tone="muted">{`${Math.round((value / Math.max(1, now.spent)) * 100)} % del total`}</T>
                </View>
                <Money value={value} weight="semibold" size={14} />
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: categoryColor(category), width: `${Math.max(3, (value / Math.max(1, now.byCategory[0]![1])) * 100)}%` }} />
              {open === category ? (
                <View style={{ gap: 6, marginTop: 6 }}>
                  {newest(category).map((m) => (
                    <View key={m.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <T size={12}>{`${new Date(m.at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} · ${m.who || category}`}</T>
                      <Money value={m.amount + (m.extra ?? 0)} size={12} />
                    </View>
                  ))}
                  <View style={{ flexDirection: 'row' }}>
                    <Pill small label="Ver en el historial" onPress={() => onShowHistory(category)} />
                  </View>
                </View>
              ) : null}
            </Pressable>
          ))}
        </Glass>
      ) : (
        <T size={13} tone="muted">No hay gastos en este período.</T>
      )}
    </View>
  );
}
