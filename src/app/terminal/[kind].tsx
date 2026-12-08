import { downloadFile, fileSha256, hasAllFilesAccess } from '@pyrohorns/llama';
import { TerminalView, linuxInstall, linuxState, terminalClose, terminalCtrl, terminalFloat, terminalUnfloat, terminalWrite } from '@pyrohorns/llama/src/terminal';
import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Group, Item } from '@/components/list';
import { T } from '@/components/text';
import { CLAUDE_CODE_COMMAND } from '@/data/claude-code';
import { TOOL_GROUPS, installCommand } from '@/data/linux-tools';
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
  const { kind, session } = useLocalSearchParams<{ kind: string; session?: string }>();
  // «Terminal Alpine» abre Alpine; «Termux» abre Termux, con Debian en otra pestaña.
  const [chosen, setChosen] = useState<DistroId>(kind === 'termux' ? 'termux' : 'alpine');
  // Del «Taller»: Debian con la sesión de ese proyecto. La dirección solo elige la sesión; nunca trae órdenes.
  if (kind === 'debian') return <Shell id="debian" tabs={[]} onTab={() => {}} sessionKey={session ? `debian#${session.replace(/#/g, '')}` : 'debian'} />;
  return <Shell key={chosen} id={chosen} tabs={kind === 'termux' ? ['termux', 'debian'] : []} onTab={setChosen} />;
}

/** Botón de la barra: reparte el ancho con los demás de su fila. */
function Key({ label, onPress, mono, on }: { label: string; onPress: () => void; mono?: boolean; on?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', height: 34, borderRadius: 7, backgroundColor: on ? pal.ink : pressed ? pal.surface2 : pal.surface })}
    >
      <T size={mono ? 12 : 13} weight={mono ? 'mono' : 'regular'} numberOfLines={1} style={on ? { color: pal.bg } : undefined}>
        {label}
      </T>
    </Pressable>
  );
}

function Shell({ id, tabs, onTab, sessionKey = id }: { id: DistroId; tabs: DistroId[]; onTab: (id: DistroId) => void; sessionKey?: string }) {
  const distro = DISTROS.find((d) => d.id === id)!;
  const pal = usePalette();
  const insets = useSafeAreaInsets();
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

  const claude = id === 'debian';
  const repos = share && id !== 'termux' && new File(REPOS_SCRIPT_URI).exists;
  const kit = id === 'debian' || id === 'termux' ? id : null;
  const [showTools, setShowTools] = useState(false);
  const press = (label: string, send: string) => (label === 'CTRL' ? setCtrl(terminalCtrl()) : (terminalWrite(send), setCtrl(false)));

  return (
    <Screen>
      {/* Cabecera de una línea: en la terminal cada fila cuenta, sobre todo con el teclado abierto. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingBottom: 2 }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={6}
          style={{ paddingHorizontal: 8, paddingVertical: 4 }}
        >
          <Icon name="back" size={20} color={pal.text} />
        </Pressable>
        {tabs.length ? (
          tabs.map((t) => (
            <Pressable
              key={t}
              onPress={() => onTab(t)}
              accessibilityRole="tab"
              accessibilityState={{ selected: t === id }}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 5, borderRadius: 8, backgroundColor: t === id ? pal.surface2 : 'transparent' }}
            >
              <T size={13} weight={t === id ? 'semibold' : 'regular'}>{DISTROS.find((d) => d.id === t)!.label}</T>
            </Pressable>
          ))
        ) : (
          <T weight="semibold" size={15}>{sessionKey === id ? `Terminal ${distro.label}` : 'Taller'}</T>
        )}
      </View>
      {state.installed ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {showTools && kit ? (
            <ScrollView contentContainerStyle={{ padding: 10, gap: 8 }}>
              <T size={12} tone="muted">
                Toca un grupo: la orden queda escrita en la terminal y la ejecutas con Intro. Úsalas solo en sistemas tuyos o con permiso.
              </T>
              <Group>
                {TOOL_GROUPS.filter((g) => g[kit].length).map((g, i) => (
                  <Item
                    key={g.label}
                    first={i === 0}
                    icon="down"
                    title={g.label}
                    subtitle={g[kit].join(', ')}
                    onPress={() => {
                      terminalWrite(installCommand(kit, g[kit]));
                      setShowTools(false);
                    }}
                  />
                ))}
                <Item
                  icon="box"
                  title="Todas"
                  subtitle="Descarga grande: varios cientos de MB"
                  onPress={() => {
                    terminalWrite(installCommand(kit, [...new Set(TOOL_GROUPS.flatMap((g) => g[kit]))]));
                    setShowTools(false);
                  }}
                />
              </Group>
            </ScrollView>
          ) : null}
          {/* La terminal solo se oculta: así conserva su sesión mientras se elige. */}
          <View style={{ display: showTools ? 'none' : 'flex', flex: 1, marginHorizontal: 2, padding: 3, backgroundColor: '#000', borderRadius: 8, overflow: 'hidden' }}>
            <TerminalView key={session} distro={sessionKey} shareStorage={share} style={{ flex: 1 }} />
          </View>
          {/* Dos filas fijas que se reparten el ancho: sin deslizar. */}
          <View style={{ paddingHorizontal: 3, paddingTop: 3, paddingBottom: Math.max(3, insets.bottom), gap: 3 }}>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              <Key
                label="Flotar"
                // La primera vez Android pide el permiso: al volver, se toca otra vez.
                onPress={() =>
                  void terminalFloat(sessionKey, share).then(
                    (result) => result === 'ok' && router.back(),
                    (e) => diag('linux', 'flotante_fallo', { error: errorSummary(e) }),
                  )
                }
              />
              {/* Queda escrito: se revisa y se pulsa Intro. */}
              {claude ? <Key label="Claude" onPress={() => terminalWrite(CLAUDE_CODE_COMMAND)} /> : null}
              {kit ? <Key label="Kit" on={showTools} onPress={() => setShowTools((v) => !v)} /> : null}
              {repos ? <Key label="Repos" onPress={() => terminalWrite(REPOS_COMMAND)} /> : null}
              <Key
                label="Reiniciar"
                onPress={() => {
                  terminalClose(sessionKey);
                  setSession((n) => n + 1);
                }}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {KEYS.map(([label, send]) => (
                <Key key={label} label={label} mono on={label === 'CTRL' && ctrl} onPress={() => press(label, send)} />
              ))}
            </View>
          </View>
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
