import { aliasSaid, isAlias } from '@/lib/contact-alias';
import { Button, useToast } from 'heroui-native';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { orderLog, suggestions, weeklyReport, type Suggestion, type WeekStats } from '@/lib/learning';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { hasAllFilesAccess, writeTextFile } from '@pyrohorns/llama';
import { dayTitle } from '@/lib/note-tools';

const pct = (x: number) => `${x} %`;
const row = (label: string, a: string, b: string) => `${label}: ${a} (semana anterior: ${b})`;
const num = (x: number | null, unit: string) => (x === null ? '—' : `${x} ${unit}`);

function lines(r: { now: WeekStats; before: WeekStats }): string[] {
  const { now: n, before: b } = r;
  return [
    row('Órdenes', String(n.orders), String(b.orders)),
    row('Entendidas a la primera', pct(n.okPct), pct(b.okPct)),
    row('Deshechas', String(n.undone), String(b.undone)),
    row('No entendidas', String(n.failed), String(b.failed)),
    row('Primera palabra', num(n.ttftS, 's'), num(b.ttftS, 's')),
    row('Velocidad', num(n.tokPerSec, 'tok/s'), num(b.tokPerSec, 'tok/s')),
    row('Respuestas con 👎', String(n.thumbsDown), String(b.thumbsDown)),
  ];
}

/**
 * P96 — Aprendizaje (decidido el 2026-12-05): informe semanal (A4), ajustes que la app propone y el usuario acepta (A5), formas de
 * decir aprendidas con su borrado (A2) y exportar el diario de órdenes para reentrenar, con un botón (A3).
 */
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
      <BackHeader title="Aprendizaje" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <SectionLabel>Esta semana</SectionLabel>
        <Group>
          <Item first icon="check" title="Informe semanal" subtitle={lines(report).join('\n')} />
        </Group>

        <SectionLabel>Sugerencias</SectionLabel>
        <Group>
          {tips.length === 0 ? (
            <Item first icon="spark" title="Nada que ajustar" subtitle="Cuando algo vaya peor, aparecerá aquí con un botón para aplicarlo." />
          ) : (
            tips.map((t, i) => (
              <Item
                key={t.id}
                first={i === 0}
                icon="spark"
                title={t.text}
                end={t.id === 'review' ? undefined : <Button size="sm" onPress={() => apply(t)}><Button.Label>Aplicar</Button.Label></Button>}
              />
            ))
          )}
        </Group>

        <SectionLabel>Formas de decir aprendidas</SectionLabel>
        <T size={12} tone="muted">
          Cuando algo no se entiende y justo después lo dices de otra forma, se guarda aquí (cifrado). La primera vez pregunta «¿Querías
          decir…?»; si dices que sí, desde entonces se aplica solo.
        </T>
        <Group>
          {learned.length === 0 ? (
            <Item first icon="chat" title="Aún nada" subtitle="Se irá llenando con el uso." />
          ) : (
            learned.map((l, i) => (
              <Item
                key={l.id}
                first={i === 0}
                icon="chat"
                title={isAlias(l) ? `«${aliasSaid(l)}» es el contacto «${l.meant}»` : `«${l.heard}» → «${l.meant}»`}
                subtitle={`${l.confirmed ? 'Confirmada' : 'Sin confirmar'} · usada ${l.uses} ${l.uses === 1 ? 'vez' : 'veces'}`}
                end={
                  <Pressable onPress={() => undo('Forma olvidada', removeLearned(l.id))} accessibilityRole="button" accessibilityLabel="Olvidar" style={{ padding: 6 }}>
                    <T size={13} tone="muted">Olvidar</T>
                  </Pressable>
                }
              />
            ))
          )}
        </Group>

        <SectionLabel>Reentrenar el modelo</SectionLabel>
        <View style={{ gap: 6 }}>
          <T size={12} tone="muted">
            Guarda el diario de órdenes (qué dijiste y si salió bien) en APK IA/datasets/frases-usuario/ para enseñar al modelo.
            Queda en el teléfono; no se sube a ningún sitio.
          </T>
          <Button onPress={() => void exportLog()}>
            <Button.Label>Exportar el diario</Button.Label>
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}
