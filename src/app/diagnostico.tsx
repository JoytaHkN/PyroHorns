import * as Clipboard from 'expo-clipboard';
import { Switch, useToast } from 'heroui-native';
import { useCallback, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { Card, Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { APP_BUILD } from '@/lib/app-build';
import { collectFullReport } from '@/lib/diag-collect';
import { formatReport, hasCrash, parseDiagnostics, type Diagnostics } from '@/lib/diagnostics';
import { reportFileName } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { clearDiagnostics, clearDiagTexts, hasAllFilesAccess, readDiagnostics, writeTextFile } from '@pyrohorns/llama';

/** Vista previa del informe completo: entero sería demasiado texto para la pantalla. */
const PREVIEW = 4000;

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
  const pal = usePalette();
  const { toast } = useToast();
  const [diag, setDiag] = useState<Diagnostics | null>(() => parseDiagnostics(readDiagnostics()));
  const reload = useCallback(() => setDiag(parseDiagnostics(readDiagnostics())), []);
  const [full, setFull] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const diagTexts = useSettings((s) => s.diagTexts);
  const toggleTexts = (on: boolean) => {
    useSettings.getState().setDiagTexts(on);
    // Al apagarlo se borran los textos guardados y el informe que ya los llevaba.
    if (!on) {
      clearDiagTexts();
      setFull(null);
    }
    toast.show({ label: on ? 'Se guardarán los textos desde ahora' : 'Textos borrados' });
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
            <SectionLabel>Informe completo</SectionLabel>
            <Button label={busy ? 'Reuniendo…' : full ? 'Volver a generar' : 'Generar informe completo'} onPress={() => !busy && void build()} />
            {full ? (
              <>
                <Button label="Guardar en APK IA/diagnosticos" onPress={() => void save(full)} />
                <Button label="Copiar" onPress={() => void Clipboard.setStringAsync(full).then(() => toast.show({ label: 'Informe copiado' }))} />
                <Button label="Compartir" onPress={() => void Share.share({ message: full }).catch(() => {})} />
                <View style={{ backgroundColor: pal.surface, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 12 }}>
                  <T size={11} selectable style={{ fontFamily: 'JetBrainsMono_400Regular', lineHeight: 15 }}>
                    {full.length > PREVIEW ? `${full.slice(0, PREVIEW)}\n… (${Math.round(full.length / 1000)} mil caracteres en total)` : full}
                  </T>
                </View>
              </>
            ) : null}
            <SectionLabel>Resumen del motor</SectionLabel>
            <View style={{ backgroundColor: pal.surface, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 12 }}>
              <T size={12} selectable style={{ fontFamily: 'JetBrainsMono_400Regular', lineHeight: 17 }}>
                {formatReport(diag, APP_BUILD)}
              </T>
            </View>
            <Card center onPress={reload}>
              <T weight="semibold" tone="ink">
                Actualizar
              </T>
            </Card>
            <Card
              center
              onPress={() => {
                clearDiagnostics();
                reload();
                toast.show({ label: 'Rastro del cierre borrado' });
              }}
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
