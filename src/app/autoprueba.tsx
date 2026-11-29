import * as Clipboard from 'expo-clipboard';
import { useToast } from 'heroui-native';
import { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { Card, SectionLabel } from '@/components/list';
import { Orb } from '@/components/orb';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { stamp } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { runSelfTest, type Progress } from '@/lib/selftest/device';
import { mark, summary } from '@/lib/selftest/report';
import { useEngine } from '@/store/engine';
import { usePalette } from '@/theme/use-palette';
import { hasAllFilesAccess, keepScreenOn, writeTextFile } from '@pyrohorns/llama';

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Card center onPress={onPress}>
      <T weight="semibold" tone="ink">
        {label}
      </T>
    </Card>
  );
}

/** Autoprueba (P38): revisiones y las frases del guion en simulación. El resultado se guarda para el agente. */
export default function SelfTest() {
  const pal = usePalette();
  const { toast } = useToast();
  const native = useEngine((s) => s.native);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const run = async () => {
    setRunning(true);
    setReport(null);
    setSaved(null);
    keepScreenOn(true);
    try {
      const text = await runSelfTest(setProgress);
      setReport(text);
      if (hasAllFilesAccess()) {
        const path = `${SHARED_MODELS_DIR}/diagnosticos/autoprueba-${stamp(new Date()).replace(' ', '_').replace(/:/g, '')}.txt`;
        await writeTextFile(path, text);
        setSaved(path);
      }
    } catch (e) {
      toast.show({ variant: 'danger', label: 'La autoprueba se detuvo', description: errorSummary(e) });
    } finally {
      keepScreenOn(false);
      setRunning(false);
    }
  };

  const rows = progress ? [...progress.checks.map((c) => `${mark(c.ok)} ${c.name}`), ...progress.steps.map((s) => `${mark(s.ok)} ${s.step.line}`)] : [];
  return (
    <Screen>
      <BackHeader title="Autoprueba" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <T size={13} tone="muted">
          Revisa base, permisos, motor, voz, calendario, contactos e internet, y recorre las frases del guion en simulación: no
          llama, no crea ni abre nada. Tarda unos minutos y deja la pantalla encendida.
        </T>
        {native ? (
          <Button label={running ? 'Probando…' : report ? 'Volver a ejecutar' : 'Ejecutar'} onPress={() => !running && void run()} />
        ) : (
          <T tone="muted">Solo en la app de Android.</T>
        )}
        {running && progress?.current ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Orb size={10} active />
            <T size={13} tone="muted" style={{ flex: 1 }}>
              {progress.current}
            </T>
          </View>
        ) : null}
        {report && progress ? (
          <>
            <T weight="bold" size={18}>
              {summary(progress.checks, progress.steps)}
            </T>
            {saved ? (
              <T size={12} tone="muted" selectable>
                Guardado: {saved}. Dile a tu agente «lee la autoprueba».
              </T>
            ) : (
              <T size={12} tone="muted">
                Sin «Todo el almacenamiento» no se guarda solo: cópialo o compártelo.
              </T>
            )}
            <Button label="Copiar resultado" onPress={() => void Clipboard.setStringAsync(report).then(() => toast.show({ label: 'Copiado' }))} />
            <Button label="Compartir" onPress={() => void Share.share({ message: report }).catch(() => {})} />
          </>
        ) : null}
        {rows.length ? (
          <>
            <SectionLabel>Resultado</SectionLabel>
            <View style={{ backgroundColor: pal.surface, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 12, gap: 4 }}>
              {rows.map((row, i) => (
                <T key={i} size={12} selectable>
                  {row}
                </T>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
