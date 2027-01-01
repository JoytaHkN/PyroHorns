import { aliasSaid, isAlias } from '@/lib/contact-alias';
import { Button, useToast } from 'heroui-native';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Group, Item, SectionLabel } from '@/components/list';
import { DashboardSection, MetricCard, MetricRow, StatusBadge } from '@/components/dashboard';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { orderLog, suggestions, weeklyReport, type Suggestion } from '@/lib/learning';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { hasAllFilesAccess, writeTextFile } from '@pyrohorns/llama';
import { dayTitle } from '@/lib/note-tools';

const num = (x: number | null, unit: string) => (x === null ? '—' : `${x} ${unit}`);

function delta(now: number, before: number): string {
  if (before === 0) return '';
  const d = now - before;
  return d > 0 ? `+${d}` : `${d}`;
}

export default function Aprendizaje() {
  const { toast } = useToast();
  const conversations = useChat((s) => s.conversations);
  const learned = useChat((s) => s.learned);
  const removeLearned = useChat((s) => s.removeLearned);
  const undo = useUndo();
  const deep = useSettings((s) => s.deep);
  const manual = useSettings((s) => s.modelOverride !== null);
  const report = useMemo(() => weeklyReport(conversations, Date.now()), [conversations]);
  const tips = suggestions(report, { deep, manualModel: manual, unconfirmed: learned.filter((l) => !l.confirmed).length });
  const { now: n, before: b } = report;

  const apply = (t: Suggestion) => {
    if (t.id === 'deepOff') useSettings.getState().setDeep(false);
    if (t.id === 'autoModel') useSettings.getState().setModelOverride(null);
    if (t.id === 'export') void exportLog();
    if (t.id === 'deepOff' || t.id === 'autoModel') toast.show({ variant: 'success', label: 'Ajuste aplicado', description: 'Se puede volver a cambiar en Agente.' });
  };

  const exportLog = async () => {
    if (!hasAllFilesAccess()) {
      toast.show({ label: 'Falta «Todo el almacenamiento»', description: 'Actívalo en Modelos.' });
      return;
    }
    const day = dayTitle(new Date());
    const path = `${SHARED_MODELS_DIR}/datasets/frases-usuario/diario-${day}.json`;
    try {
      await writeTextFile(path, JSON.stringify({ exportado: new Date().toISOString(), ordenes: orderLog(conversations), aprendidas: learned }, null, 2));
      toast.show({ variant: 'success', label: 'Diario exportado', description: path });
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo exportar', description: errorSummary(e) });
    }
  };

  return (
    <Screen>
      <BackHeader title="Aprendizaje" subtitle="Cómo te entiende el asistente" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        {/* KPIs de la semana */}
        <MetricRow>
          <MetricCard value={`${n.orders}`} label="Órdenes" delta={delta(n.orders, b.orders)} />
          <MetricCard
            value={`${n.okPct}%`}
            label="Entendidas"
            delta={delta(n.okPct, b.okPct)}
            color={n.okPct >= 90 ? '#22C55E' : n.okPct >= 70 ? '#EAB308' : '#E5484D'}
          />
          <MetricCard value={`${n.failed}`} label="Fallidas" delta={delta(n.failed, b.failed)} color={n.failed > 0 ? '#E5484D' : undefined} />
        </MetricRow>

        {/* Rendimiento */}
        <DashboardSection title="Rendimiento">
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={13}>Primer token</T>
              <T weight="mono" size={13}>{num(n.ttftS, 's')}</T>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={13}>Velocidad</T>
              <T weight="mono" size={13}>{num(n.tokPerSec, 'tok/s')}</T>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={13}>Deshechas</T>
              <T weight="mono" size={13}>{`${n.undone}`}</T>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={13}>Con 👎</T>
              <T weight="mono" size={13}>{`${n.thumbsDown}`}</T>
            </View>
          </View>
        </DashboardSection>

        {/* Sugerencias */}
        {tips.length > 0 && (
          <DashboardSection title="Sugerencias">
            {tips.map((t) => (
              <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8 }}>
                <StatusBadge label="!" color="#EAB308" />
                <T size={13} style={{ flex: 1 }}>{t.text}</T>
                {t.id !== 'review' && (
                  <Button size="sm" hitSlop={8} onPress={() => apply(t)}><Button.Label>Aplicar</Button.Label></Button>
                )}
              </View>
            ))}
          </DashboardSection>
        )}

        {/* Formas aprendidas */}
        <SectionLabel>Formas de decir aprendidas</SectionLabel>
        <T size={12} tone="muted">
          Cuando algo no se entiende y justo despues lo dices de otra forma, se guarda aqui (cifrado). La primera vez pregunta «¿Querias
          decir…?»; si dices que si, desde entonces se aplica solo.
        </T>
        <Group>
          {learned.length === 0 ? (
            <Item first icon="chat" title="Aun nada" subtitle="Se ira llenando con el uso." />
          ) : (
            learned.map((l, i) => (
              <Item
                key={l.id}
                first={i === 0}
                icon="chat"
                title={isAlias(l) ? `«${aliasSaid(l)}» es el contacto «${l.meant}»` : `«${l.heard}» → «${l.meant}»`}
                subtitle={`${l.confirmed ? 'Confirmada' : 'Sin confirmar'} · usada ${l.uses} ${l.uses === 1 ? 'vez' : 'veces'}`}
                end={
                  <Pressable hitSlop={8} onPress={() => undo('Forma olvidada', removeLearned(l.id))} accessibilityRole="button" accessibilityLabel="Olvidar" style={{ padding: 6 }}>
                    <T size={13} tone="muted">Olvidar</T>
                  </Pressable>
                }
              />
            ))
          )}
        </Group>

        {/* Reentrenar */}
        <SectionLabel>Reentrenar el modelo</SectionLabel>
        <View style={{ gap: 6 }}>
          <T size={12} tone="muted">
            Guarda el diario de ordenes (que dijiste y si salio bien) en APK IA/datasets/frases-usuario/ para ensenar al modelo.
            Queda en el telefono; no se sube a ningun sitio.
          </T>
          <Button onPress={() => void exportLog()}>
            <Button.Label>Exportar el diario</Button.Label>
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}
