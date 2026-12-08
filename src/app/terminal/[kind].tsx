import { downloadFile, fileSha256, hasAllFilesAccess } from '@pyrohorns/llama';
import { TerminalView, linuxInstall, linuxState, terminalClose, terminalCtrl, terminalWrite } from '@pyrohorns/llama/src/terminal';
import { File, Paths } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { BackHeader, Screen } from '@/components/screen';
import { Group, Item } from '@/components/list';
import { T } from '@/components/text';
import { ALPINE } from '@/data/linux';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { plainPath } from '@/lib/model-files';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

const ESC = '\u001b';
const KEYS: [string, string][] = [['ESC', ESC], ['TAB', '\t'], ['CTRL', ''], ['↑', `${ESC}[A`], ['↓', `${ESC}[B`], ['←', `${ESC}[D`], ['→', `${ESC}[C`], ['/', '/'], ['-', '-'], ['|', '|']];

/** Descarga Alpine, comprueba la huella (S12-C) y lo instala. */
async function installAlpine(step: (text: string) => void): Promise<void> {
  const done = keepWorking('Instalando Linux…');
  const archive = `${plainPath(Paths.cache.uri)}/alpine.tar.gz`;
  try {
    step(`Descargando Alpine ${ALPINE.version}…`);
    if (!(await downloadFile(ALPINE.url, archive))) throw new Error('No se pudo descargar.');
    step('Comprobando…');
    if ((await fileSha256(archive)) !== ALPINE.sha256) {
      // Se borra: si quedara, el reintento seguiría sobre un archivo malo.
      new File(Paths.cache, 'alpine.tar.gz').delete();
      throw new Error('La descarga no coincide con la huella esperada: no se instala.');
    }
    step('Instalando…');
    await linuxInstall(archive);
    diag('linux', 'instalado', { version: ALPINE.version });
  } finally {
    done();
  }
}

export default function Terminal() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const pal = usePalette();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [state, setState] = useState(() => linuxState());
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ctrl, setCtrl] = useState(false);
  // Cambiar la llave vuelve a crear la terminal (sesión nueva).
  const [session, setSession] = useState(0);

  if (kind === 'termux') {
    return (
      <Screen>
        <BackHeader title="Termux" />
        <T tone="muted" style={{ padding: 16 }}>
          Termux y las otras distribuciones llegan en la parte 4c. Mientras tanto usa «Terminal Alpine».
        </T>
      </Screen>
    );
  }

  const install = async () => {
    setError(null);
    try {
      await installAlpine(setStep);
      setState(linuxState());
    } catch (e) {
      setError(e instanceof Error ? e.message : errorSummary(e));
      diag('linux', 'fallo', { error: errorSummary(e) });
    } finally {
      setStep(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Terminal Alpine" />
      {state.installed ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View style={{ flex: 1, margin: 8, padding: 6, backgroundColor: '#000', borderRadius: 14, overflow: 'hidden' }}>
            <TerminalView key={session} shareStorage={share} style={{ flex: 1 }} />
          </View>
          <ScrollView horizontal keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6, paddingHorizontal: 8, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
            {KEYS.map(([label, send]) => (
              <Pressable
                key={label}
                onPress={() => (label === 'CTRL' ? setCtrl(terminalCtrl()) : (terminalWrite(send), setCtrl(false)))}
                accessibilityRole="button"
                accessibilityLabel={`Tecla ${label}`}
                style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 8, backgroundColor: label === 'CTRL' && ctrl ? pal.ink : pal.surface }}
              >
                <T size={13} weight="mono" style={label === 'CTRL' && ctrl ? { color: pal.bg } : undefined}>
                  {label}
                </T>
              </Pressable>
            ))}
            <Pressable
              onPress={() => {
                terminalClose();
                setSession((n) => n + 1);
              }}
              accessibilityRole="button"
              style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 8, backgroundColor: pal.surface }}
            >
              <T size={13}>Reiniciar</T>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <View style={{ padding: 12, gap: 10 }}>
          <T tone="muted">
            Linux dentro de PyroHorns. Escribe en su carpeta /workspace{share ? ' y ve tus archivos en /sdcard' : '; para ver tus archivos activa «Todo el almacenamiento» en Modelos'}.
          </T>
          {state.supported ? (
            <Group>
              <Item first icon="down" title={step ?? `Instalar Alpine Linux (${ALPINE.megabytes} MB)`} subtitle="Una sola vez" onPress={step ? undefined : () => void install()} />
            </Group>
          ) : (
            <T>Este teléfono no puede ejecutar el Linux incluido.</T>
          )}
          {error ? <T style={{ color: pal.ink }}>{error}</T> : null}
        </View>
      )}
    </Screen>
  );
}
