import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Collapsible } from '@/components/list';
import { AnilloMeta } from '@/components/meta-viva';
import { Ring } from '@/components/ring';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { BarraViva, ColumnaViva } from '@/components/vivo';
import { UsageSheet } from '@/components/usage-sheet';
import { UsoOpenCodeGo } from '@/components/uso-opencode-go';
import { Pill } from '@/components/premium';
import { modelById } from '@/data/models';
import { dayKey } from '@/lib/calendar';
import { compare, usd, verdict } from '@/lib/api-cost';
import { chatStats } from '@/lib/chat-stats';
import { current, thousands, totalSpent } from '@/lib/claude-usage';
import { useChat } from '@/store/chat';
import { useClaude } from '@/store/claude';
import { useCatastro } from '@/store/catastro';
import { NOMBRE_CLASE, resumenCatastro } from '@/lib/catastro-vista';
import { usePalette, useTheme } from '@/theme/use-palette';
import { revisarConsumoPasado } from '@/lib/consumo-pasado-run';

const WEEK = 7 * 86_400_000;
const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Una barra con su nombre y su porcentaje. Va fuera de la pantalla: definida dentro, React la recrearía en cada cambio y la animación empezaría de cero. */
function BarraEtiquetada({ percent, label, color }: { percent: number; label: string; color: string }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={13} numberOfLines={1} style={{ flex: 1 }}>{label}</T>
        <T size={13} weight="semibold">{`${percent} %`}</T>
      </View>
      <BarraViva percent={percent} color={color} />
    </View>
  );
}

/** Cuánto se usa el Taller (Claude Code) y los modelos del teléfono. */
export default function Uso() {
  const pal = usePalette();
  const theme = useTheme();
  const conversations = useChat((s) => s.conversations);
  const { limits, days, spent, lifetime, projectLifetime, plan, setPlan } = useClaude();
  const [detail, setDetail] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const alternar = (id: string) => setAbierto((a) => (a === id ? null : id));
  const [now, setNow] = useState(Date.now());
  // Lo anterior a que la app guardara el total por proyecto: de los registros de Claude Code (P038, punto 3).
  useEffect(() => void revisarConsumoPasado(), []);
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
  const total = lifetime ?? totalSpent(spent);
  const local = chatStats(conversations, now - WEEK);
  const cmp = compare(days, plan, now);
  // Cada proyecto, desde que se usa (si aún no tiene acumulado, lo de su conversación abierta).
  const byProject = Object.entries({ ...spent, ...projectLifetime })
    .filter(([, s]) => s.cost > 0)
    .sort((a, b) => b[1].cost - a[1].cost)
    .slice(0, 5);
  const five = current(limits?.fiveHour, now);
  const seven = current(limits?.week, now);
  const catastro = resumenCatastro(useCatastro((s) => s.registro));
  const dolar = (n: number) => `US$${n.toFixed(2).replace('.', ',')}`;
  const nombreModelo = (id: string) => modelById(id).name || id.split(/[:/]/).pop() || id;
  return (
    <Screen>
      <BackHeader title="Uso" subtitle="Los últimos 7 días" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        {/* P097: «Esta semana» manda: lo gastado, cuánto es de tu plan y los 7 días; lo demás, en desplegables con su cifra. */}
        <Glass raised style={{ borderRadius: 26, padding: 18, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>ESTA SEMANA</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={26} weight="bold" maxScale={1.3}>{`US$${weekCost.toFixed(2).replace('.', ',')}`}</T>
              <T size={12} tone="muted" maxScale={1.3}>{`${week.reduce((n, d) => n + d.turns, 0)} respuestas · ${thousands(total.read + total.written)} tokens en total`}</T>
            </View>
            {cmp ? <AnilloMeta limite percent={(100 * cmp.month) / Math.max(1, plan)} size={64} stroke={7} label={`${Math.round((100 * cmp.month) / Math.max(1, plan))} %`} /> : null}
          </View>
          <T size={11} tone="muted" maxScale={1.3}>{cmp ? `Proyectado a 30 días: ${usd(cmp.month)} · tu plan: ${usd(plan)} al mes` : 'Hacen falta unos 3 días de uso del Taller para proyectar el mes.'}</T>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 96, marginTop: 4 }}>
            {week.map((d, i) => (
              <View key={i} style={{ alignItems: 'center', gap: 4 }}>
                <ColumnaViva ancho={22} alto={(70 * d.turns) / most} color={d.turns ? theme.colors[1] : pal.surface2} />
                <T size={10} tone="muted">{d.letter}</T>
              </View>
            ))}
          </View>
        </Glass>

        <Collapsible title="Taller (Claude Code)" detail={`US$${weekCost.toFixed(2).replace('.', ',')} esta semana · US$${total.cost.toFixed(2).replace('.', ',')} desde el inicio`} open={abierto === 'taller'} onToggle={() => alternar('taller')}>
          <T size={12} tone="muted">{`US$${total.cost.toFixed(2).replace('.', ',')} desde el inicio (también lo usado desde la terminal).`}</T>
          {limits ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {five ? <Ring percent={five.percent} size={56} stroke={6} color={theme.colors[1]} label /> : null}
              {seven ? <Ring percent={seven.percent} size={56} stroke={6} color={theme.colors[0]} label /> : null}
              <View style={{ flex: 1, gap: 4 }}>
                <T size={13} weight="semibold">5 horas y semana</T>
                <View style={{ flexDirection: 'row' }}>
                  <Pill small label="Ver detalle" onPress={() => setDetail(true)} />
                </View>
              </View>
            </View>
          ) : (
            <T size={12} tone="muted">El uso de tu plan aparece después del primer mensaje en el Taller.</T>
          )}
          {byProject.length ? (
            <View style={{ gap: 2 }}>
              <T size={12} tone="muted">Por proyecto (en total):</T>
              {byProject.map(([path, s]) => (
                <T key={path} size={12}>{`${path.split('/').filter(Boolean).pop() ?? path} · ${usd(s.cost)} · ${s.turns} respuestas`}</T>
              ))}
            </View>
          ) : null}
        </Collapsible>

        <Collapsible title="OpenCode Go" detail="Cupo de 5 horas, semanal y mensual" open={abierto === 'go'} onToggle={() => alternar('go')}>
          <UsoOpenCodeGo />
        </Collapsible>

        <Collapsible title="Chat del teléfono" detail={local.answers ? `${local.answers} ${local.answers === 1 ? 'respuesta' : 'respuestas'} esta semana` : 'Sin respuestas esta semana'} open={abierto === 'chat'} onToggle={() => alternar('chat')}>
          <T size={13} tone="muted">{local.answers ? `${local.answers} ${local.answers === 1 ? 'respuesta' : 'respuestas'}${local.speed ? ` · ${local.speed.toFixed(1).replace('.', ',')} tok/s de media` : ''}` : 'Sin respuestas esta semana.'}</T>
          {local.byModel.slice(0, 5).map(([id, count]) => <BarraEtiquetada key={id} percent={Math.round((100 * count) / local.answers)} label={modelById(id).name} color={theme.colors[1]} />)}
        </Collapsible>

        <Collapsible title="Lo que costaría por API" detail={cmp ? `${usd(cmp.month)} proyectado a 30 días` : 'Aún sin datos'} open={abierto === 'api'} onToggle={() => alternar('api')}>
          {cmp ? (
            <>
              <T size={13}>{`${usd(cmp.spent)} en ${cmp.basis} ${cmp.basis === 1 ? 'día' : 'días'} · proyectado a 30 días: ${usd(cmp.month)}`}</T>
              <T size={13} weight="semibold">{verdict(cmp)}</T>
              <T size={12} tone="muted">{`Con DeepSeek, ese mismo uso costaría ≈ ${usd(cmp.flash)} (Flash) o ≈ ${usd(cmp.pro)} (Pro) al mes. Es una estimación: depende de cuánto acierte su memoria y de si su calidad te alcanza.`}</T>
            </>
          ) : (
            <T size={12} tone="muted">Hacen falta unos 3 días de uso del Taller para proyectar el mes. Se cuenta desde esta versión: lo anterior no estaba guardado.</T>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={12} tone="muted" style={{ flex: 1 }}>{`Tu plan: ${usd(plan)} al mes`}</T>
            {[20, 100, 200].map((v) => (
              <Pill key={v} small label={`$${v}`} onPress={() => setPlan(v)} />
            ))}
          </View>
        </Collapsible>

        {catastro.filas.length ? (
          <Collapsible title="Catastro de la modalidad" detail={`${catastro.totalUsos} usos`} open={abierto === 'catastro'} onToggle={() => alternar('catastro')}>
            <T size={12} tone="muted">Cómo rinde cada función con OpenCode Go (de pago), gratis o Claude. {catastro.totalUsos} usos · {dolar(catastro.totalUsd)} cuando el motor informa el costo.</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {catastro.porClase.map((c) => (
                <Pill key={c.clase} small label={`${NOMBRE_CLASE[c.clase]}: ${c.usos}${c.usd > 0 ? ` · ${dolar(c.usd)}` : ''}`} />
              ))}
            </View>
            {catastro.filas.map((f) => (
              <View key={f.funcion} style={{ gap: 2, borderTopWidth: 1, borderTopColor: pal.line, paddingTop: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <T size={13} weight="semibold" style={{ flex: 1 }}>{f.nombre}</T>
                  <T size={12} tone="muted">{f.usos} usos{f.usd > 0 ? ` · ${dolar(f.usd)}` : ''}</T>
                </View>
                <T size={11} tone="muted">{f.modelos.map((m) => `${nombreModelo(m.modelId)} (${NOMBRE_CLASE[m.clase]}) ×${m.usos}`).join(' · ')}</T>
              </View>
            ))}
          </Collapsible>
        ) : null}
      </ScrollView>
      <UsageSheet open={detail} onClose={() => setDetail(false)} limits={limits} />
    </Screen>
  );
}
