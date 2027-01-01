import { hasAllFilesAccess } from '@pyrohorns/llama';
import { TerminalView, cliInstalled, linuxRun, terminalLinks, linuxState, terminalAlt, terminalClose, terminalCtrl, terminalFloat, terminalUnfloat, terminalWrite } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, PanResponder, Pressable, ScrollView, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '@/components/dialog';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { Group, Item } from '@/components/list';
import { T } from '@/components/text';
import { CODEX_ASOCIAR, CODEX_COMMAND } from '@/data/agent-clis';
import { asInTerminal, cuentaTerminalDe, SLOT_LABEL, terminalRefresh } from '@/lib/cuentas-dobles';
import { codexConCuenta } from '@/lib/inicio-sesion';
import { CLAUDE_CODE_COMMAND } from '@/data/claude-code';
import { PC_GROUPS, PHONE_GROUPS, installCommand } from '@/data/linux-tools';
import { DISTROS, type DistroId } from '@/data/linux';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { installLinux } from '@/lib/linux-install';
import { ensureNode } from '@/lib/node-setup';
import { ANDCODE_SCRIPT } from '@/lib/projects';
import { useSettings } from '@/store/settings';
import { MAX_TABS, tabKey, useTerminalTabs } from '@/store/terminal-tabs';
import { TEXT_MAX, TEXT_MIN, useTerminalUi } from '@/store/terminal-ui';
import { usePalette } from '@/theme/use-palette';

const REPOS_SCRIPT_URI = `file://${encodeURI(ANDCODE_SCRIPT)}`;
const REPOS_COMMAND = `sh "${ANDCODE_SCRIPT}" && cd /workspace/repos && ls`;
const ESC = '\u001b';
/** Las dos filas de Termux, de a 7 teclas. Mantener pulsada «/» escribe «|» y «-» escribe «_». */
const ROWS: [string, string][][] = [
  [['ESC', ESC], ['/', '/'], ['-', '-'], ['HOME', `${ESC}[H`], ['↑', `${ESC}[A`], ['END', `${ESC}[F`], ['PGUP', `${ESC}[5~`]],
  [['TAB', '\t'], ['CTRL', ''], ['ALT', ''], ['←', `${ESC}[D`], ['↓', `${ESC}[B`], ['→', `${ESC}[C`], ['PGDN', `${ESC}[6~`]],
];
const LONG: Record<string, string> = { '/': '|', '-': '_' };

export default function Terminal() {
  // `kind` se conserva en la dirección por compatibilidad: todo es Debian.
  const { session } = useLocalSearchParams<{ kind: string; session?: string }>();
  // Debian puede traer la sesión de un proyecto del «Taller». La dirección solo elige la sesión; nunca trae órdenes.
  return <Shell id="debian" sessionKey={session ? `debian#${session.replace(/#/g, '')}` : 'debian'} />;
}

/** Botón de la barra: reparte el ancho con los demás de su fila. */
function Key({ label, onPress, onLongPress, mono, on, compact }: { label: string; onPress: () => void; onLongPress?: () => void; mono?: boolean; on?: boolean; compact?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      {...(onLongPress ? { onLongPress, delayLongPress: 350 } : {})}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        alignItems: 'center',
        justifyContent: 'center',
        ...(compact ? { minHeight: 32, paddingVertical: 4, paddingHorizontal: 4 } : { height: 38 }),
        borderRadius: 7,
        backgroundColor: on ? pal.ink : pressed ? pal.surface2 : pal.surface,
      })}
    >
      <T size={mono ? 12 : 13} weight={mono ? 'mono' : 'regular'} numberOfLines={1} style={on ? { color: pal.bg } : undefined}>
        {label}
      </T>
    </Pressable>
  );
}

/**
 * Intro y tamaño de letra (pedido del usuario): un grupo de botones sobre la terminal, abajo a la derecha, que se arrastra a donde estorbe
 * menos (el lugar queda guardado). Tocar escribe Intro; arrastrar lo mueve.
 */
function Floating() {
  const pal = usePalette();
  const ui = useTerminalUi();
  const start = useRef({ dx: ui.dx, dy: ui.dy });
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const at = drag ?? { dx: ui.dx, dy: ui.dy };
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Solo se arrastra si el dedo se movió: un toque simple llega a los botones.
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
        onPanResponderGrant: () => {
          start.current = { dx: useTerminalUi.getState().dx, dy: useTerminalUi.getState().dy };
        },
        // La esquina es fija: moverse a la derecha o abajo es restar.
        onPanResponderMove: (_, g) => setDrag({ dx: start.current.dx - g.dx, dy: start.current.dy - g.dy }),
        onPanResponderRelease: (_, g) => {
          useTerminalUi.getState().set({ dx: Math.max(0, start.current.dx - g.dx), dy: Math.max(0, start.current.dy - g.dy) });
          setDrag(null);
        },
        onPanResponderTerminate: () => setDrag(null),
      }),
    [],
  );
  if (!ui.enter) return null;
  const small = { width: 44, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.surface } as const;
  return (
    <View {...pan.panHandlers} style={{ position: 'absolute', right: 10 + Math.max(0, at.dx), bottom: 10 + Math.max(0, at.dy), gap: 6, alignItems: 'center', opacity: 0.6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => ui.set({ textSize: Math.max(TEXT_MIN, ui.textSize - 1) })} accessibilityRole="button" accessibilityLabel="Letra más chica" style={small}>
          <T size={13} weight="semibold">A−</T>
        </Pressable>
        <Pressable onPress={() => ui.set({ textSize: Math.min(TEXT_MAX, ui.textSize + 1) })} accessibilityRole="button" accessibilityLabel="Letra más grande" style={small}>
          <T size={15} weight="semibold">A+</T>
        </Pressable>
      </View>
      <Pressable hitSlop={12} onPress={() => terminalWrite('\r')} accessibilityRole="button" accessibilityLabel="Intro" style={{ width: 62, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pal.ink }}>
        <T size={20} weight="bold" style={{ color: pal.bg }}>⏎</T>
      </Pressable>
    </View>
  );
}

function Shell({ id, sessionKey = id }: { id: DistroId; sessionKey?: string }) {
  const distro = DISTROS.find((d) => d.id === id)!;
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [state, setState] = useState(() => linuxState(id));
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ctrl, setCtrl] = useState(false);
  const [alt, setAlt] = useState(false);
  // Cambiar la llave vuelve a crear la terminal (sesión nueva).
  const [session, setSession] = useState(0);
  // Abrir la pantalla recoge la ventana flotante: la sesión se ve en un solo sitio.
  useEffect(() => void terminalUnfloat().catch(() => {}), []);
  // Node va con Debian: tras instalarlo, o al abrir la terminal si el que ya había no lo tiene.
  useEffect(() => {
    if (!state.installed) return;
    void ensureNode().catch((e: unknown) => Alert.alert('Node.js no quedó instalado', `${e instanceof Error ? e.message : errorSummary(e)}\n\nSe vuelve a intentar al abrir la terminal.`));
  }, [state.installed]);

  const install = async () => {
    setError(null);
    try {
      await installLinux(distro, setStep);
      setState(linuxState(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : errorSummary(e));
      diag('linux', 'fallo', { error: errorSummary(e) });
    } finally {
      setStep(null);
    }
  };

  const claude = id === 'debian';
  const codex = id === 'debian';
  const checkingCodex = useRef(false);
  /**
   * Un solo inicio de Codex: la cuenta se asocia en Perfil y aquí solo se comprueba. Sin instalar, la orden lo instala en la terminal
   * (una sola vez) y, si después falta la cuenta, lo dice. Si la comprobación no responde, la orden escrita vuelve a mirarlo.
   */
  const openCodex = async () => {
    if (checkingCodex.current) return;
    if (!cliInstalled('codex')) return terminalWrite(terminalRefresh(CODEX_COMMAND));
    checkingCodex.current = true;
    try {
      // La cuenta que usará `codex` en esta terminal (spec 002): la elegida para la terminal (por defecto la 2, si ya se preparó).
      const elegida = cuentaTerminalDe(useSettings.getState().cuentaTerminal, 'codex');
      const status = String(await linuxRun(`{ ${asInTerminal('codex', 'codex login status', elegida)}; } 2>&1 | head -n 4`, share, 15).catch(() => ''));
      if (/not logged in/i.test(status) && !codexConCuenta(status)) {
        const which = `la ${SLOT_LABEL[status.includes('CUENTA=terminal') ? 'terminal' : 'app']} (tu cuenta de ChatGPT)`;
        Alert.alert('Falta asociar tu cuenta', `Codex ya está instalado. Asocia ${which} una sola vez en ${CODEX_ASOCIAR}.`, [
          { text: 'Ahora no', style: 'cancel' },
          { text: 'Asociar cuenta', onPress: () => router.push('/inicio-sesion') },
        ]);
        return;
      }
    } finally {
      checkingCodex.current = false;
    }
    // Vuelve a cargar las funciones de las cuentas: si se cambió la cuenta elegida para la terminal con ella abierta, vale la nueva.
    terminalWrite(terminalRefresh(CODEX_COMMAND));
  };
  const repos = share && new File(REPOS_SCRIPT_URI).exists;
  const kit = id === 'debian';
  const [showTools, setShowTools] = useState(false);
  const textSize = useTerminalUi((u) => u.textSize);
  // Pestañas solo en la terminal «de siempre» (no en la sesión de un proyecto del Taller).
  const tabbed = sessionKey === id;
  const tabs = useTerminalTabs((t) => t.byDistro[id]) ?? { ids: [1], active: 1, next: 2 };
  const liveKey = tabbed ? tabKey(id, tabs.active) : sessionKey;
  const actions: { label: string; on?: boolean; onPress: () => void }[] = [
    {
      label: 'Flotar',
      // La primera vez Android pide el permiso: al volver, se toca otra vez.
      onPress: () =>
        void terminalFloat(liveKey, share).then(
          (result) => result === 'ok' && router.back(),
          (e) => diag('linux', 'flotante_fallo', { error: errorSummary(e) }),
        ),
    },
    // Queda escrito: se revisa y se pulsa Intro.
    ...(claude ? [{ label: 'Claude', onPress: () => terminalWrite(terminalRefresh(CLAUDE_CODE_COMMAND)) }] : []),
    ...(codex ? [{ label: 'Codex', onPress: () => void openCodex() }] : []),
    ...(kit ? [{ label: 'Kit', on: showTools, onPress: () => setShowTools((v) => !v) }] : []),
    {
      label: 'Enlace',
      onPress: () => {
        const links = terminalLinks();
        const url = links[links.length - 1];
        if (!url) return Alert.alert('Sin enlaces', 'No veo ninguna dirección web en la terminal.');
        void Clipboard.setStringAsync(url);
        Alert.alert('Enlace copiado', `${url.length > 90 ? `${url.slice(0, 90)}…` : url}\n\nYa está en el portapapeles: pégalo donde lo necesites.`, [
          { text: 'Abrir en el navegador', onPress: () => void Linking.openURL(url) },
          { text: 'Listo', style: 'cancel' },
        ]);
      },
    },
    ...(repos ? [{ label: 'Repos', onPress: () => terminalWrite(REPOS_COMMAND) }] : []),
    {
      label: 'Reiniciar',
      onPress: () =>
        Alert.alert('¿Reiniciar la terminal?', 'Se cierra la sesión actual y se abre una nueva.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Reiniciar', style: 'destructive', onPress: () => { terminalClose(liveKey); setSession((n) => n + 1); } },
        ]),
    },
  ];
  const half = Math.ceil(actions.length / 2);
  const actionRows = actions.length > 4 ? [actions.slice(0, half), actions.slice(half)] : [actions];
  const press = (label: string, send: string) => {
    if (label === 'CTRL') return setCtrl(terminalCtrl());
    if (label === 'ALT') return setAlt(terminalAlt());
    // Con ALT puesto, la tecla va precedida de ESC (así lo entienden las terminales).
    if (alt) {
      terminalAlt();
      setAlt(false);
      terminalWrite(`${ESC}${send}`);
    } else terminalWrite(send);
    setCtrl(false);
  };

  return (
    <Screen bar={false} side={false} fill>
      {/* Cabecera compacta: volver, título y pestañas en una línea; las acciones en dos filas fijas sin desplazamiento lateral. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingBottom: 4 }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={6}
          style={{ paddingHorizontal: 8, paddingVertical: 4 }}
        >
          <Icon name="back" size={20} color={pal.text} />
        </Pressable>
        <T weight="semibold" size={15} numberOfLines={1}>{sessionKey === id ? distro.label : 'Taller'}</T>
        {state.installed && tabbed ? (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
            <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, alignItems: 'center' }} style={{ flexGrow: 0, flexShrink: 1 }}>
              {tabs.ids.map((n) => (
                <View key={n} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 10, backgroundColor: n === tabs.active ? pal.ink : pal.line }}>
                  <Pressable hitSlop={8} onPress={() => useTerminalTabs.getState().select(id, n)} accessibilityRole="button" accessibilityLabel={`Pestaña ${n}`} style={{ paddingLeft: 12, paddingRight: tabs.ids.length > 1 ? 4 : 12, paddingVertical: 6 }}>
                    <T size={13} weight="semibold" style={{ color: n === tabs.active ? pal.bg : pal.text }}>{`${n}`}</T>
                  </Pressable>
                  {tabs.ids.length > 1 ? (
                    <Pressable onPress={() => terminalClose(useTerminalTabs.getState().close(id, n))} accessibilityRole="button" accessibilityLabel={`Cerrar pestaña ${n}`} hitSlop={6} style={{ paddingRight: 10, paddingLeft: 2, paddingVertical: 6 }}>
                      <T size={13} style={{ color: n === tabs.active ? pal.bg : pal.text }}>✕</T>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </ScrollView>
            {tabs.ids.length < MAX_TABS ? (
              <Pressable hitSlop={8} onPress={() => useTerminalTabs.getState().open(id)} accessibilityRole="button" accessibilityLabel="Nueva pestaña" style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: pal.line }}>
                <T size={13} weight="semibold">＋</T>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      {state.installed ? (
        <View style={{ paddingHorizontal: 6, paddingBottom: 4, gap: 4 }}>
          {actionRows.map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 4 }}>
              {row.map((a) => (
                <Key key={a.label} compact label={a.label} on={a.on} onPress={a.onPress} />
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {state.installed ? (
        <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
          {showTools && kit ? (
            <ScrollView contentContainerStyle={{ padding: 10, gap: 8 }}>
              <T size={12} tone="muted">
                Toca un grupo: la orden queda escrita en la terminal y la ejecutas con Intro. Úsalas solo en sistemas tuyos o con permiso.
              </T>
              <Group>
                {PHONE_GROUPS.map((g, i) => (
                  <Item
                    key={g.label}
                    first={i === 0}
                    icon="down"
                    title={g.label}
                    subtitle={g.debian.join(', ')}
                    onPress={() => {
                      terminalWrite(installCommand(g.debian));
                      setShowTools(false);
                    }}
                  />
                ))}
                <Item
                  icon="box"
                  title="Todas las del teléfono"
                  subtitle="Descarga grande: varios cientos de MB"
                  onPress={() => {
                    terminalWrite(installCommand([...new Set(PHONE_GROUPS.flatMap((g) => g.debian))]));
                    setShowTools(false);
                  }}
                />
              </Group>
              <T weight="semibold" style={{ marginTop: 8 }}>🖥️ Solo para PC</T>
              <T size={12} tone="muted">
                Necesitan root real, la tarjeta de red o el hardware del equipo: en el teléfono se pueden instalar pero no funcionan. Úsalas en la edición de PC (Debian o Kubuntu), en equipos tuyos o con permiso.
              </T>
              <Group>
                {PC_GROUPS.map((g, i) => (
                  <Item
                    key={g.label}
                    first={i === 0}
                    icon="down"
                    title={`${g.label} · para PC`}
                    subtitle={g.debian.join(', ')}
                    onPress={() => {
                      terminalWrite(installCommand(g.debian));
                      setShowTools(false);
                    }}
                  />
                ))}
                <Item
                  icon="box"
                  title="Todas las de PC"
                  subtitle="Descarga grande; solo en un PC"
                  onPress={() => {
                    terminalWrite(installCommand([...new Set(PC_GROUPS.flatMap((g) => g.debian))]));
                    setShowTools(false);
                  }}
                />
              </Group>
            </ScrollView>
          ) : null}
          {/* La terminal solo se oculta: así conserva su sesión mientras se elige. */}
          <View style={{ display: showTools ? 'none' : 'flex', flex: 1, marginHorizontal: 2, padding: 3, backgroundColor: '#000', borderRadius: 8, overflow: 'hidden' }}>
            <TerminalView key={`${liveKey}-${session}`} distro={liveKey} shareStorage={share} textSize={textSize} style={{ flex: 1 }} />
            {showTools ? null : <Floating />}
          </View>
          {/* Las dos filas de Termux, pegadas al teclado. */}
          <View style={{ paddingHorizontal: 3, paddingTop: 3, paddingBottom: Math.max(3, insets.bottom), gap: 3 }}>
            {ROWS.map((row, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 3 }}>
                {row.map(([label, send]) => (
                  <Key key={label} label={label} mono on={(label === 'CTRL' && ctrl) || (label === 'ALT' && alt)} onPress={() => press(label, send)} {...(LONG[label] ? { onLongPress: () => terminalWrite(LONG[label]!) } : {})} />
                ))}
              </View>
            ))}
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
