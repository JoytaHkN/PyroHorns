/** Inicio de Finanzas (como el de Tally): el saldo de cada cuenta arriba, lo gastado del período alrededor de una dona y un toque por gasto. */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { accounts, balance } from '@/lib/cuentas';
import { ledger } from '@/lib/historial';
import { finTap } from '@/lib/finanzas-haptic';
import { alerts, CATEGORIES, emojiFor, pesos } from '@/lib/finanzas';
import { PERIODS, rangeOf, shift, spendingIn, type Period } from '@/lib/resumen';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { usePalette } from '@/theme/use-palette';
import { Donut, categoryColor } from './donut';
import type { Go } from './tipos';
import { Dot, Money, colorOf } from './ui';

export function Inicio({ go, extra, top }: { go: Go; extra?: React.ReactNode; top?: React.ReactNode }) {
  const pal = usePalette();
  const records = useChat((s) => s.money);
  const custom = useFinanzas((s) => s.customCategories);
  const check = useFinanzas((s) => s.balanceCheck);
  const lastCheck = useFinanzas((s) => s.lastCheck);
  const hide = useFinanzas((s) => s.hide);
  const center = useFinanzas((s) => s.donutCenter);
  const [eye, setEye] = useState(false);
  const [period, setPeriod] = useState<Period>(useFinanzas.getState().homeSpan);
  const [back, setBack] = useState(0);
  const list = accounts(records);
  const payDay = useFinanzas((f) => f.payDay);
  const anchor = shift(period, new Date(), -back, payDay);
  const range = rangeOf(period, anchor, payDay);
  const sp = useMemo(() => spendingIn(records, range.from, range.to), [records, range.from, range.to]);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const day = useMemo(() => ledger(records).filter((e) => !e.archived && (e.kind === 'gasto' || e.kind === 'ingreso') && e.at >= range.from && e.at <= range.to).slice(0, 12), [records, range.from, range.to]);
  const warnings = back === 0 ? alerts(records, new Date(), payDay) : [];
  const cats = [...CATEGORIES.gasto.map((c) => c.id).filter((c) => c !== 'Cargos'), ...custom.gasto];

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {list.map((a, i) => (
          <Pressable hitSlop={8} key={a.id} onPress={() => go({ t: 'ajuste', account: a.id })} accessibilityRole="button" accessibilityLabel={`${a.name}. Ajustar saldo`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Dot color={colorOf(i)} />
            <View>
              <T size={11} tone="muted" numberOfLines={1}>{a.name}</T>
              <Money value={balance(a.id, records)} size={14} weight="semibold" revealed={eye} />
            </View>
          </Pressable>
        ))}
        {hide ? <Chip label={eye ? '🙈' : '👁'} soft onPress={() => setEye(!eye)} /> : null}
        {!list.length ? <T size={13} tone="muted">Aún no tienes cuentas: crea la primera en la pestaña Patrimonio para ver tus saldos aquí.</T> : null}
      </View>

      {top}

      {check && list.length && lastCheck !== todayKey ? (
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 8 }}>
          <T weight="semibold">Revisión de hoy</T>
          <T size={13}>¿Tus saldos siguen coincidiendo con tu banco y tu billetera?</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill small primary label="Sí, coinciden" onPress={() => useFinanzas.getState().set({ lastCheck: todayKey })} />
            <Pill small label="Ajustar" onPress={() => go({ t: 'ajuste' })} />
          </View>
        </Glass>
      ) : null}

      <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Chip label="‹" soft onPress={() => setBack((n) => n + 1)} />
          <View style={{ alignItems: 'center' }}>
            <T weight="semibold">{range.label}</T>
            <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
              {PERIODS.filter((p) => p.id !== 'semana').map((p) => (
                <Chip key={p.id} label={p.label} soft={period !== p.id} onPress={() => (setPeriod(p.id), setBack(0))} />
              ))}
            </View>
          </View>
          <Chip label="›" soft onPress={back ? () => setBack((n) => n - 1) : undefined} />
        </View>
        <Donut data={sp.byCategory}>
          <T size={11} tone="muted" numberOfLines={1}>{center === 'queda' ? 'Queda' : center === 'entro' ? 'Entró' : 'Gastado'}</T>
          <Money value={center === 'queda' ? sp.income - sp.spent : center === 'entro' ? sp.income : sp.spent} size={22} weight="bold" revealed={eye} />
          <T size={11} tone="muted" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{center === 'gastado' ? `Entró ${hide && !eye ? '••••' : pesos(sp.income)}` : `Gastado ${hide && !eye ? '••••' : pesos(sp.spent)}`}</T>
        </Donut>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {sp.byCategory.slice(0, 5).map(([c, v]) => (
            <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Dot color={categoryColor(c)} size={8} />
              <T size={11}>{`${c} ${hide && !eye ? '' : pesos(v)}`}</T>
            </View>
          ))}
        </View>
      </Glass>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill primary label="Anotar" icon="plus" onPress={() => go({ t: 'mov', initial: { kind: 'gasto' } })} />
        <Pill label="Ingreso" onPress={() => go({ t: 'mov', initial: { kind: 'ingreso', category: 'Sueldo' } })} />
        <Pill label="Transferir" onPress={() => go({ t: 'transfer' })} />
        <Pill label="Ajustar saldo" onPress={() => go({ t: 'ajuste' })} />
      </View>
      <T size={12} tone="muted">Un toque por gasto: elige la categoría y escribe el monto.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {cats.map((c) => (
          <Chip key={c} label={`${emojiFor(c)} ${c}`} soft onPress={() => (finTap(), go({ t: 'mov', initial: { kind: 'gasto', category: c } }))} />
        ))}
      </View>

      {day.length ? (
        <View style={{ gap: 6 }}>
          <T weight="semibold">{period === 'dia' ? 'Movimientos del día' : 'Últimos movimientos del período'}</T>
          {day.map((e) => (
            <Pressable key={e.key} onPress={() => {
                const m = records.find((r) => r.id === e.id);
                if (m?.type === 'mov') go({ t: 'mov', initial: m });
              }} accessibilityRole="button" accessibilityLabel={`${e.title}, ${pesos(e.amount)}`}>
              <Glass style={{ borderRadius: 16, padding: 12, gap: 2 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T weight="semibold" size={14} numberOfLines={1} style={{ flex: 1 }}>{e.title}</T>
                  <Money value={e.sign * e.amount} size={14} weight="semibold" revealed={eye} />
                </View>
                <T size={12} tone="muted" numberOfLines={1}>{`${new Date(e.at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} · ${new Date(e.at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}${e.place ? ` · ${e.place}` : ''} · ${e.category}`}</T>
                {e.detail ? <T size={12} numberOfLines={3}>{e.detail}</T> : null}
              </Glass>
            </Pressable>
          ))}
        </View>
      ) : null}
      {warnings.length ? (
        <Glass style={{ borderRadius: 20, padding: 14, gap: 8 }}>
          <T weight="semibold">Avisos</T>
          {warnings.map((w) => (
            <T key={w} size={13}>{w}</T>
          ))}
        </Glass>
      ) : null}
      {extra}
    </View>
  );
}
