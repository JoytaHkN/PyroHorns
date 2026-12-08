import { downloadFile, fileSha256, hasAllFilesAccess } from '@pyrohorns/llama';
import { TerminalView, linuxInstall, linuxState, terminalClose, terminalCtrl, terminalFloat, terminalUnfloat, terminalWrite } from '@pyrohorns/llama/src/terminal';
import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { BackHeader, Screen } from '@/components/screen';
import { Group, Item } from '@/components/list';
import { T } from '@/components/text';
import { CLAUDE_CODE_COMMAND } from '@/data/claude-code';
import { DISTROS, type Distro, type DistroId } from '@/data/linux';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { plainPath } from '@/lib/model-files';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

/** Repositorios empaquetados desde and-code en la carpeta compartida (2026-12-08). */
const REPOS_SCRIPT = '/sdcard/IA/Proyectos/APK IA/repos-and-code/importar.sh';
const REPOS_SCRIPT_URI = `file://${encodeURI(REPOS_SCRIPT)}`;
const REPOS_COMMAND = `sh "${REPOS_SCRIPT}" && cd /workspace/repos && ls`;
const ESC = '\u001b';
const KEYS: [string, string][] = [['ESC', ESC], ['TAB', '\t'], ['CTRL', ''], ['↑', `${ESC}[A`], ['↓', `${ESC}[B`], ['←', `${ESC}[D`], ['→', `${ESC}[C`], ['/', '/'], ['-', '-'], ['|', '|']];

/** Descarga el sistema, comprueba la huella (S12-C) y lo instala. */
async function install_(distro: Distro, step: (text: string) => void): Promise<void> {
  const done = keepWorking('Instalando Linux…');
  const file = `${distro.id}.paquete`;
  const archive = `${plainPath(Paths.cache.uri)}/${file}`;
  try {
    step(`Descargando ${distro.label} ${distro.version}…`);
    if (!(await downloadFile(distro.url, archive))) throw new Error('No se pudo descargar.');
    step('Comprobando…');
    if ((await fileSha256(archive)) !== distro.sha256) {
      // Se borra: si quedara, el reintento seguiría sobre un archivo malo.
      new File(Paths.cache, file).delete();
      throw new Error('La descarga no coincide con la huella esperada: no se instala.');
    }
    step('Instalando… (puede tardar un par de minutos)');
    await linuxInstall(distro.id, archive);
    new File(Paths.cache, file).delete();
    diag('linux', 'instalado', { sistema: distro.id, version: distro.version });
  } finally {
    done();
  }
}

export default function Terminal() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  // «Terminal Alpine» abre Alpine; «Termux» abre Termux, con Debian y Ubuntu en pestañas.
  const [chosen, setChosen] = useState<DistroId>(kind === 'termux' ? 'termux' : 'alpine');
  return <Shell key={chosen} id={chosen} tabs={kind === 'termux' ? ['termux', 'debian', 'ubuntu'] : []} onTab={setChosen} />;
}

function Shell({ id, tabs, onTab }: { id: DistroId; tabs: DistroId[]; onTab: (id: DistroId) => void }) {
  const distro = DISTROS.find((d) => d.id === id)!;
  const pal = usePalette();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [state, setState] = useState(() => linuxState(id));
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ctrl, setCtrl] = useState(false);
  // Cambiar la llave vuelve a crear la terminal (sesión nueva).
  const [session, setSession] = useState(0);
  // Abrir la pantalla recoge la ventana flotante: la sesión se ve en un solo sitio.
  useEffect(() => void terminalUnfloat().catch(() => {}), []);

  const install = async () => {
    setError(null);
    try {
      await install_(distro, setStep);
      setState(linuxState(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : errorSummary(e));
      diag('linux', 'fallo', { error: errorSummary(e) });
    } finally {
      setStep(null);
    }
  };

  return (
    <Screen>
      <BackHeader title={tabs.length ? distro.label : 'Terminal Alpine'} />
      {tabs.length ? (
        <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 12 }}>
          {tabs.map((t) => (
            <Pressable
              key={t}
              onPress={() => onTab(t)}
              accessibilityRole="tab"
              accessibilityState={{ selected: t === id }}
              style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: t === id ? pal.surface2 : pal.surface }}
            >
              <T size={13} weight={t === id ? 'semibold' : 'regular'}>{DISTROS.find((d) => d.id === t)!.label}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      {state.installed ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <View style={{ flex: 1, margin: 8, padding: 6, backgroundColor: '#000', borderRadius: 14, overflow: 'hidden' }}>
            <TerminalView key={session} distro={id} shareStorage={share} style={{ flex: 1 }} />
          </View>
          <ScrollView horizontal keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6, paddingHorizontal: 8, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
            <Pressable
              onPress={() =>
                // La primera vez Android pide el permiso: al volver, se toca otra vez.
                void terminalFloat(id, share).then(
                  (result) => result === 'ok' && router.back(),
                  (e) => diag('linux', 'flotante_fallo', { error: errorSummary(e) }),
                )
              }
              accessibilityRole="button"
              accessibilityLabel="Terminal en ventana flotante"
              style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 8, backgroundColor: pal.surface }}
            >
              <T size={13}>Flotar</T>
            </Pressable>
            {id === 'debian' || id === 'ubuntu' ? (
              <Pressable
                // Queda escrito: se revisa y se pulsa Intro.
                onPress={() => terminalWrite(CLAUDE_CODE_COMMAND)}
                accessibilityRole="button"
                accessibilityLabel="Instalar o abrir Claude Code"
                style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 8, backgroundColor: pal.surface }}
              >
                <T size={13}>Claude Code</T>
              </Pressable>
            ) : null}
            {share && id !== 'termux' && new File(REPOS_SCRIPT_URI).exists ? (
              <Pressable
                // Queda escrito: se pulsa Intro. Solo copia los que falten.
                onPress={() => terminalWrite(REPOS_COMMAND)}
                accessibilityRole="button"
                accessibilityLabel="Importar los repositorios de and-code"
                style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 8, backgroundColor: pal.surface }}
              >
                <T size={13}>Mis repos</T>
              </Pressable>
            ) : null}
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
                terminalClose(id);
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
            {distro.hint} Comparte la carpeta workspace con los demás{share ? ' y ve tus archivos en /sdcard' : '; para ver tus archivos activa «Todo el almacenamiento» en Modelos'}.
          </T>
          {state.supported ? (
            <Group>
              <Item first icon="down" title={step ?? `Instalar ${distro.label} (${distro.megabytes} MB)`} subtitle="Una sola vez" onPress={step ? undefined : () => void install()} />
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
