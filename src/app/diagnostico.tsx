import * as Clipboard from 'expo-clipboard';
import { Switch, useToast } from 'heroui-native';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Share } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Card, Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { APP_BUILD } from '@/lib/app-build';
import { cpuLine, cpuSummary } from '@/lib/cpu-monitor';
import { cpuEntries, onCpuEntry, sampleCpu } from '@/lib/cpu-sampler';
import { collectFullReport } from '@/lib/diag-collect';
import { formatReport, hasCrash, parseDiagnostics, type Diagnostics } from '@/lib/diagnostics';
import { reportFileName } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { useSettings } from '@/store/settings';
import { clearDiagnostics, clearDiagTexts, hasAllFilesAccess, readDiagnostics, writeTextFile } from '@pyrohorns/llama';

/** Vista previa del informe completo: entero sería demasiado texto para la pantalla. */
const PREVIEW = 4000;
/** Intervalos de consumo que se ven aquí (el informe lleva los 60). */
const CPU_SHOWN = 15;

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Card center onPress={onPress}>
      <T weight="semibold" tone="ink">
        {label}
      </T>
    </Card>
  );
}

/** Rastros del motor y cierres que registró Android; el informe completo reúne todo lo técnico (P36). */
export default function Diagnostico() {
  const { toast } = useToast();
  const [diag, setDiag] = useState<Diagnostics | null>(() => parseDiagnostics(readDiagnostics()));
  const reload = useCallback(() => setDiag(parseDiagnostics(readDiagnostics())), []);
  const [full, setFull] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cpu, setCpu] = useState(cpuEntries);
  const [measuring, setMeasuring] = useState(false);
  useEffect(() => onCpuEntry(() => setCpu(cpuEntries())), []);
  const measure = async () => {
    setMeasuring(true);
    await sampleCpu();
    setMeasuring(false);
  };
  const diagTexts = useSettings((s) => s.diagTexts);
  const toggleTexts = (on: boolean) => {
    useSettings.getState().setDiagTexts(on);
    if (!on) {
      Alert.alert('¿Dejar de guardar textos?', 'Se borran los textos ya guardados y el informe que los llevaba.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => { useSettings.getState().setDiagTexts(false); clearDiagTexts(); setFull(null); toast.show({ label: 'Textos borrados' }); } },
      ]);
      return;
    }
    toast.show({ label: 'Se guardarán los textos desde ahora' });
  };
  const build = async () => {
    setBusy(true);
    try {
      setFull((await collectFullReport()) ?? 'No se pudo reunir el informe.');
    } catch (e) {
      setFull(`No se pudo reunir el informe: ${errorSummary(e)}`);
    } finally {
      setBusy(false);
    }
  };
  // Guardado en la carpeta del proyecto, el agente lo lee sin tener que pegarlo.
  const save = async (text: string) => {
    if (!hasAllFilesAccess()) {
      toast.show({ label: 'Falta «Todo el almacenamiento»', description: 'Actívalo en Modelos, o usa Copiar o Compartir.' });
      return;
    }
    const path = `${SHARED_MODELS_DIR}/diagnosticos/${reportFileName(new Date())}`;
    try {
      await writeTextFile(path, text);
      toast.show({ variant: 'success', label: 'Informe guardado', description: path });
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo guardar', description: errorSummary(e) });
    }
  };

  return (
    <Screen>
      <BackHeader title="Diagnóstico del motor" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        {diag === null ? (
          <T tone="muted">El motor nativo no está disponible en esta plataforma (solo Android).</T>
        ) : (
          <>
            <T size={13} tone="muted">
              {hasCrash(diag)
                ? 'Se detectó un cierre inesperado. Mantén pulsado el texto de abajo para seleccionarlo, cópialo y pégalo en el chat de tu agente.'
                : 'No hay cierres inesperados registrados. Aquí aparecerán si el motor se cae o Android cierra la app.'}
            </T>
            <Group>
              <Item
                first
                icon="chat"
                title="Incluir textos"
                subtitle="Solo mientras reproduces un fallo: lo dictado, tus mensajes y las respuestas (pueden nombrar personas). Al apagarlo se borran."
                onPress={() => toggleTexts(!diagTexts)}
                end={<Switch isSelected={diagTexts} onSelectedChange={toggleTexts} />}
              />
            </Group>
            <SectionLabel>Consumo (CPU y calor)</SectionLabel>
            <T size={12} tone="muted">
              Cuánto procesador gastaron la app y sus procesos aparte (el Linux de la terminal, la VPN) en la última hora, con el calor del teléfono. Se mide sola cada minuto con la app abierta, sin despertar nada en segundo plano: al volver se ve lo gastado mientras tanto.
            </T>
            <Glass style={{ borderRadius: 14, padding: 12 }}>
              <T size={11} selectable style={{ fontFamily: 'JetBrainsMono_400Regular', lineHeight: 15 }}>
                {[...cpuSummary(cpu), ...(cpu.length ? ['', ...cpu.slice(-CPU_SHOWN).map(cpuLine).reverse()] : [])].join('\n')}
              </T>
            </Glass>
            <Button label={measuring ? 'Midiendo…' : 'Medir hasta ahora'} onPress={() => !measuring && void measure()} />
            <SectionLabel>Informe completo</SectionLabel>
            <Button label={busy ? 'Reuniendo…' : full ? 'Volver a generar' : 'Generar informe completo'} onPress={() => !busy && void build()} />
            {full ? (
              <>
                <Button label="Guardar en APK IA/diagnosticos" onPress={() => void save(full)} />
                <Button label="Copiar" onPress={() => void Clipboard.setStringAsync(full).then(() => toast.show({ label: 'Informe copiado' }))} />
                <Button label="Compartir" onPress={() => void Share.share({ message: full }).catch(() => {})} />
                <Glass style={{ borderRadius: 14, padding: 12 }}>
                  <T size={11} selectable style={{ fontFamily: 'JetBrainsMono_400Regular', lineHeight: 15 }}>
                    {full.length > PREVIEW ? `${full.slice(0, PREVIEW)}\n… (${Math.round(full.length / 1000)} mil caracteres en total)` : full}
                  </T>
                </Glass>
              </>
            ) : null}
            <SectionLabel>Resumen del motor</SectionLabel>
            <Glass style={{ borderRadius: 14, padding: 12 }}>
              <T size={12} selectable style={{ fontFamily: 'JetBrainsMono_400Regular', lineHeight: 17 }}>
                {formatReport(diag, APP_BUILD)}
              </T>
            </Glass>
            <Card center onPress={reload}>
              <T weight="semibold" tone="ink">
                Actualizar
              </T>
            </Card>
            <Card
              center
              onPress={() =>
                Alert.alert('¿Borrar el rastro?', 'Se pierde la información del ultimo cierre.', [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Borrar', style: 'destructive', onPress: () => { clearDiagnostics(); reload(); toast.show({ label: 'Rastro del cierre borrado' }); } },
                ])
              }
            >
              <T weight="semibold" tone="ink">
                Borrar el rastro del último cierre
              </T>
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
