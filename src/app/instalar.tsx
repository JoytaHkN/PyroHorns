import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { desktop } from '@/lib/desktop';
import { planFor, remaining, sizeLabel, TIERS, totalMegabytes, type StepState, type Tier } from '@/lib/instalar-todo';
import { useInstalar } from '@/store/instalar';

const MARK: Record<StepState, string> = { pending: '○', running: '⏳', done: '✓', failed: '✕' };

/** Instalar lo que la app puede usar, por lotes (Básico → Completo), con datos o wifi: solo se muestra el tamaño. */
export default function Instalar() {
  const { states, errors, note, running, tier: active, refresh, start, stop } = useInstalar();
  const [shown, setShown] = useState<Tier>('basico');
  const all = useMemo(() => planFor('completo'), []);

  useEffect(() => {
    if (!desktop) void refresh(all);
  }, [refresh, all, running]);

  const installed = useMemo(() => new Set(Object.entries(states).filter(([, v]) => v === 'done').map(([k]) => k)), [states]);
  const steps = planFor(shown);

  if (desktop) {
    return (
      <Screen>
        <BackHeader title="Instalar" subtitle="Lotes para tu Linux" />
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">En este equipo</T>
            <T size={12} tone="muted">Abre una terminal en la carpeta de PyroHorns y ejecuta uno de estos (pide tu contraseña de sudo; usa tu GPU NVIDIA si hay):</T>
            {TIERS.map((t) => (
              <T key={t.key} size={12} selectable style={{ fontFamily: 'monospace' }}>{`bash kubuntu/instalar-todo.sh ${t.key}`}</T>
            ))}
          </Glass>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="Instalar" subtitle="Todo lo que la app puede usar, por lotes" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
          <T size={13} weight="semibold">Con datos móviles o wifi</T>
          <T size={12} tone="muted">
            Cada lote incluye los anteriores. Lo que ya está instalado se salta, y si un paso falla se sigue con el resto: vuelve a tocar el lote para reintentar. Las descargas
            llevan su huella; las herramientas de terceros se bajan de su sitio al instalarlas.
          </T>
          <Pill primary label={running ? 'Instalando…' : `Instalar todo (${sizeLabel(totalMegabytes(remaining(planFor('completo'), installed)))})`} onPress={running ? undefined : () => void start('completo')} />
          {running ? <Pill small label="Detener después de este paso" onPress={stop} /> : null}
          {note ? <T size={12} tone="muted">{note}</T> : null}
        </Glass>

        <SectionLabel>Lotes</SectionLabel>
        <Group>
          {TIERS.map((t, i) => {
            const need = remaining(planFor(t.key), installed);
            return (
              <Item
                key={t.key}
                first={i === 0}
                icon="down"
                title={`${t.label}${need.length === 0 ? ' · completo ✓' : ''}`}
                subtitle={`${t.what}${need.length ? `\nFalta: ${need.length} ${need.length === 1 ? 'paso' : 'pasos'} · ${sizeLabel(totalMegabytes(need))}` : ''}`}
                onPress={() => setShown(t.key)}
                end={need.length && !running ? <Pill small label="Instalar" onPress={() => void start(t.key)} /> : undefined}
              />
            );
          })}
        </Group>

        <SectionLabel>{`Pasos de «${TIERS.find((t) => t.key === shown)?.label ?? ''}»${active && running ? '' : ''}`}</SectionLabel>
        <Group>
          {steps.map((s, i) => {
            const st = states[s.id] ?? 'pending';
            return (
              <Item
                key={s.id}
                first={i === 0}
                icon="chip"
                title={`${MARK[st]} ${s.label}`}
                subtitle={[s.megabytes ? sizeLabel(s.megabytes) : '', s.external ?? '', errors[s.id] ?? ''].filter(Boolean).join(' · ')}
              />
            );
          })}
        </Group>
        <View style={{ height: 8 }} />
        <T size={11} tone="muted">Frigate solo se prepara en el PC (aquí no hay contenedores). GHunt y geo-sleuth son para revisar tu propia cuenta o tus propias fotos.</T>
      </ScrollView>
    </Screen>
  );
}
