import { dejarSitioEnDebian } from '@/lib/procesos-debian';
import { mensajeDeSalida, murioPorSenal } from '@/lib/salida-agente';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { addAgentListener, agentSend, agentSendRaw, agentStart, agentStop, agyHasToken, agyLogout, agyPrepare, cliInstalled, openCodeStart, openCodeStatus, openCodeStop } from '@pyrohorns/llama/src/terminal';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { installCli } from '@/data/agent-clis';
import { acquireAgy, AgyBusyError, refreshAgyModels } from '@/lib/agy-local';
import { agyAwaitingCode, agyLoginFailure, agyLoginMenuVisible, agyLoginScript, agyOAuthUrl, stripAnsi } from '@/lib/local-agents';
import { olvidarLlavePago, refreshOpenCodeModels } from '@/lib/opencode-local';
import { readMailbox } from '@/lib/bank-sync';
import { deleteCloudKey, forgetTerminalCloudKey, getCloudKey, saveCloudKey } from '@/lib/cloud';
import { cuentaDe, cuentaTerminalDe, installTerminalShellScript, opencodeDataHome, agyTerminalPrefix, agyTerminalTokenScript, dualLine, dualCheckScript, dualLogoutScript, dualStatusScript, openrouterTerminalKeyScript, opencodeKeyScript, parseDualStatus, SLOT_LABEL, validKey, type DualService, type DualStatus, type Slot } from '@/lib/cuentas-dobles';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { SERVICES, loginScript, logoutScript, parseStatus, pending, plain, serviceCopy, statusScript, type Service, type Status } from '@/lib/inicio-sesion';
import { keepWorking } from '@/lib/background';
import { pasosDeInicio } from '@/lib/guias';
import { diag } from '@/lib/diag-log';
import { runJob } from '@/lib/linux-job';
import { CLOUDS, connectedClouds, statusScript as cloudStatusScript, type CloudId } from '@/lib/nubes';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { elegirCuentaTerminal, useCuentasEstado } from '@/store/cuentas-estado';
import { Chips } from '@/components/chips';
import { Collapsible } from '@/components/list';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { PasosEnCurso } from '@/components/pasos';
import { Spinner } from '@/components/spinner';

interface Active {
  service: Service;
  slot: Slot;
  id: string;
  output: string;
}

/**
 * Inicio de sesión: el lugar principal para entrar a GitHub, Claude, ChatGPT (Codex), las nubes, el correo y las llaves de modelos.
 * Lo que inicies aquí sirve en toda la app; la terminal queda solo para casos excepcionales.
 */
export default function InicioSesion() {
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const pal = usePalette();
  const installed = linuxState('debian').installed;
  const [status, setStatus] = useState<Record<Service, Status> | null>(null);
  const [clouds, setClouds] = useState<CloudId[] | null>(null);
  const [mail, setMail] = useState<string | null | undefined>(undefined);
  const [keys, setKeys] = useState<string[] | null>(null);
  const [active, setActive] = useState<Active | null>(null);
  // Spec 002: cada agente con dos cuentas (app y terminal), cada una con su estado.
  const [dual, setDual] = useState<DualStatus | null>(null);
  /** La llave que se está escribiendo (OpenCode u OpenRouter, de una cuenta). */
  const [keyFor, setKeyFor] = useState<{ service: 'opencode' | 'openrouter'; slot: Slot } | null>(null);
  const [keyText, setKeyText] = useState('');
  const [code, setCode] = useState('');
  const opened = useRef<string | null>(null);
  // Agentes locales sin clave: OpenCode (su servidor en el teléfono) y Antigravity (Google).
  const [oc, setOc] = useState<{ installed: boolean; running: boolean; port?: number; count: number } | null>(null);
  const [agy, setAgy] = useState<{ installed: boolean; token: boolean; count: number } | null>(null);
  const [agentBusy, setAgentBusy] = useState<string | null>(null);
  const [agyActive, setAgyActive] = useState<{ id: string; output: string } | null>(null);
  // Pasados 30 s sin dirección de Google ni código pedido, se deja de mostrar «cargando» y se enseña qué dice la CLI.
  const [agySlow, setAgySlow] = useState(false);
  /** Qué cuenta de Antigravity se está iniciando (spec 002). */
  const [agySlot, setAgySlot] = useState<Slot>('app');
  const agySlotRef = useRef<Slot>('app');
  /** ¿Ya tiene sesión esa cuenta? La de la app la mira el módulo nativo; la de la terminal, su archivo en Debian. */
  const agyHasSession = async (slot: Slot) => (slot === 'app' ? agyHasToken() : (await linuxRun(agyTerminalTokenScript(), false, 10).catch(() => '')).includes('SI'));
  const agyMenu = useRef(false);
  const agyLink = useRef<string | null>(null);
  const agyWaiting = useRef<string | null>(null);
  const agyRelease = useRef<(() => void) | null>(null);

  const refreshAgents = useCallback(() => {
    const debian = linuxState('debian').installed;
    const ocInstalled = debian && cliInstalled('opencode');
    const server = ocInstalled ? openCodeStatus() : { running: false };
    setOc({ installed: ocInstalled, running: !!server.running, port: server.port, count: useLocalAgents.getState().openCode.length });
    const agyInstalled = debian && cliInstalled('agy');
    setAgy({ installed: agyInstalled, token: agyInstalled && agyHasToken(), count: useLocalAgents.getState().agy.length });
  }, []);
  useEffect(() => refreshAgents(), [refreshAgents]);

  const installAgent = (id: 'opencode' | 'agy') => {
    if (agentBusy) return;
    if (!installed) return Alert.alert('Falta Debian', 'Instálalo primero en Explorar → Terminal (se hace una sola vez).');
    setAgentBusy(id);
    void runJob(installCli(id), false, id === 'agy' ? 'Instalando Antigravity…' : 'Instalando OpenCode…')
      .then(({ code: exit, output }) => {
        if (exit !== 0) Alert.alert('No se pudo instalar', output.split('\n').filter(Boolean).slice(-5).join('\n') || 'Revisa la conexión.');
      })
      .finally(() => {
        setAgentBusy(null);
        refreshAgents();
      });
  };

  const toggleOpenCode = () => {
    if (agentBusy) return;
    if (oc?.running) {
      openCodeStop();
      refreshAgents();
      return;
    }
    if (!oc?.installed) return installAgent('opencode');
    setAgentBusy('opencode');
    const share = useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
    void openCodeStart(share, opencodeDataHome(cuentaDe(useSettings.getState().cuentaAgente, 'opencode')))
      .then(() => refreshOpenCodeModels())
      .then((list) => Alert.alert('OpenCode encendido', `${list.length} modelos disponibles, sin clave. Elígelos en el chat, arriba del cuadro de escribir.`))
      .catch((e: unknown) => Alert.alert('No se pudo encender OpenCode', e instanceof Error ? e.message : 'Inténtalo otra vez.'))
      .finally(() => {
        setAgentBusy(null);
        refreshAgents();
      });
  };

  const findAgyModels = () => {
    if (agentBusy) return;
    setAgentBusy('agy-models');
    void refreshAgyModels()
      .then((list) => Alert.alert('Antigravity', list.length ? `${list.length} modelos de tu cuenta.` : 'No ofreció modelos. Comprueba que entraste con tu cuenta.'))
      .catch(() => Alert.alert('Antigravity', 'No se pudo preguntar por los modelos.'))
      .finally(() => {
        setAgentBusy(null);
        refreshAgents();
      });
  };

  /** Entra en Antigravity sin terminal: la CLI en un PTY, eligiendo «Google OAuth» y pegando el código. */
  const startAgy = (slot: Slot = 'app', force = false) => {
    if (agyActive || agentBusy) return;
    if (active) return Alert.alert('Ya hay un inicio de sesión en curso', 'Termínalo o cancélalo antes de abrir otro: cada uno abre varios procesos y Android cierra los que sobran.');
    if (!installed) return Alert.alert('Falta Debian', 'Instálalo primero en Explorar → Terminal (se hace una sola vez).');
    if (!cliInstalled('agy')) return installAgent('agy');
    agyPrepare('/workspace');
    const id = `agy:login:${slot}:${Date.now()}`;
    setAgySlot(slot);
    agySlotRef.current = slot;
    agyMenu.current = false;
    agyLink.current = null;
    agyWaiting.current = id;
    setCode('');
    setAgyActive({ id, output: '' });
    const release = keepWorking('Entrando en Antigravity…', '/inicio-sesion', { notify: false, maxMs: 15 * 60_000 });
    // Un solo proceso de Antigravity a la vez: si el chat está usando uno, esto espera su turno.
    void (force ? Promise.resolve(() => {}) : acquireAgy(20_000)).then((free) => {
      if (agyWaiting.current !== id) {
        free();
        release();
        return;
      }
      agyRelease.current = free;
      const off = addAgentListener((e) => {
        if (e.id !== id) return;
        if (e.line !== undefined) {
          const line = `${e.line}\n`;
          setAgyActive((a) => (a && a.id === id ? { ...a, output: (a.output + line).slice(-40000) } : a));
          return;
        }
        off.remove();
        release();
        agyRelease.current?.();
        agyRelease.current = null;
        setAgyActive(null);
        void agyHasSession(slot).then((ok) => {
          refreshAgents();
          void refresh().catch(() => {});
          if (ok) Alert.alert('Antigravity', `Entraste con tu cuenta de Google (${SLOT_LABEL[slot].toLowerCase()}).`);
          else if (e.exit !== 0 && e.exit !== 130) Alert.alert('No se pudo entrar', murioPorSenal(e.exit) ? mensajeDeSalida('Antigravity', e.exit, undefined) : 'Antigravity se cerró antes de terminar. Prueba otra vez.');
        });
      });
      void dejarSitioEnDebian('login').then(() => agentStart(id, slot === 'terminal' ? `${installTerminalShellScript(useSettings.getState().cuentaTerminal)} && ${agyTerminalPrefix()} ${agyLoginScript()}` : agyLoginScript(), false)).catch((e: unknown) => {
        off.remove();
        release();
        agyRelease.current?.();
        agyRelease.current = null;
        setAgyActive(null);
        Alert.alert('No se pudo iniciar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
      });
    }).catch((e: unknown) => {
      release();
      if (agyWaiting.current === id) agyWaiting.current = null;
      setAgyActive(null);
      if (e instanceof AgyBusyError) {
        Alert.alert('Antigravity está ocupado', 'Otra tarea de Antigravity (un chat o la lista de modelos) no ha terminado. Espera un momento o entra de todos modos.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Entrar de todos modos', onPress: () => startAgy(slot, true) },
        ]);
      } else Alert.alert('No se pudo iniciar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    });
  };

  const agyClean = agyActive ? stripAnsi(agyActive.output) : '';
  const agyUrl = agyActive ? agyOAuthUrl(agyClean) : null;
  const agyId = agyActive?.id;
  const agyNeedsCode = !!agyActive && agyAwaitingCode(agyClean);
  const agyProblem = agyActive ? agyLoginFailure(agyClean) : null;
  useEffect(() => {
    setAgySlow(false);
    if (!agyId) return;
    const t = setTimeout(() => setAgySlow(true), 30_000);
    return () => clearTimeout(t);
  }, [agyId]);
  useEffect(() => {
    if (!agyId) return;
    if (agyLoginMenuVisible(agyClean) && !agyMenu.current) {
      agyMenu.current = true;
      agentSendRaw(agyId, '\r');
    }
    if (agyUrl && agyLink.current !== agyUrl) {
      agyLink.current = agyUrl;
      void Linking.openURL(agyUrl);
    }
  }, [agyId, agyClean, agyUrl]);
  // La CLI sigue abierta después de entrar: se confirma por el token y se cierra.
  useEffect(() => {
    if (!agyId) return;
    // Con la Cuenta 2 cada mirada arranca Debian: no se lanza otra hasta que vuelva la anterior.
    let looking = false;
    const timer = setInterval(() => {
      if (looking) return;
      looking = true;
      void agyHasSession(agySlotRef.current).finally(() => { looking = false; }).then((ok) => {
        if (!ok) return;
        agentStop(agyId);
        setAgyActive(null);
        refreshAgents();
      });
    }, 2000);
    return () => clearInterval(timer);
  }, [agyId, refreshAgents]);
  // Si se sale de la pantalla a media entrada, el proceso se cierra.
  const agyLive = useRef<string | null>(null);
  useEffect(() => {
    agyLive.current = agyId ?? null;
  }, [agyId]);
  useEffect(() => () => {
    agyWaiting.current = null;
    if (agyLive.current) agentStop(agyLive.current);
  }, []);

  const sendAgyCode = () => {
    if (!agyActive || !code.trim()) return;
    agentSendRaw(agyActive.id, `${code.trim()}\r`);
    setCode('');
  };
  const cancelAgy = () => {
    agyWaiting.current = null;
    if (agyActive) agentStop(agyActive.id);
    setAgyActive(null);
  };
  const agySignOut = () =>
    Alert.alert('Cerrar sesión de Antigravity', 'Se borra el token guardado en este teléfono. Lo que ya hiciste no se borra.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => { agyLogout(); refreshAgents(); } },
    ]);

  const refresh = useCallback(async () => {
    if (installed) {
      // Las cuentas de siempre y las dobles en un solo arranque de Debian (cada lector toma solo sus líneas).
      const [a, b] = [await runJob(`${statusScript()}; ${dualStatusScript()}`, false, 'Mirando tus cuentas…'), await runJob(cloudStatusScript(), false, 'Mirando tus nubes…')];
      setStatus(parseStatus(a.output));
      setClouds(connectedClouds(b.output));
      const both = parseDualStatus(a.output, !!(await getCloudKey('openrouter').catch(() => null)));
      setDual(both);
      // Lo mismo sirve al escoger el agente (Taller y chat general): así no se vuelve a mirar enseguida.
      useCuentasEstado.getState().set(both);
    } else {
      setStatus({ github: { state: 'falta' }, claude: { state: 'falta' }, codex: { state: 'falta' } });
      setClouds([]);
      setDual(parseDualStatus('', !!(await getCloudKey('openrouter').catch(() => null))));
    }
    setMail((await readMailbox())?.user ?? null);
    const names: string[] = [];
    for (const c of CLOUD_COMPANIES) if (!c.keyless && (await getCloudKey(c.id).catch(() => null))) names.push(c.name);
    setKeys(names);
  }, [installed]);
  useEffect(() => void refresh().catch(() => {}), [refresh]);

  const start = async (service: Service, slot: Slot = 'app') => {
    if (active) return;
    if (agyActive) return Alert.alert('Ya hay un inicio de sesión en curso', 'Termínalo o cancélalo antes de abrir otro: cada uno abre varios procesos y Android cierra los que sobran.');
    if (!installed) return Alert.alert('Falta Debian', 'Instálalo primero en Explorar → Terminal (se hace una sola vez).');
    const id = `login:${service}:${slot}:${Date.now()}`;
    let out = '';
    opened.current = null;
    setCode('');
    setActive({ service, slot, id, output: '' });
    const release = keepWorking('Iniciando sesión…', '/inicio-sesion', { notify: false, maxMs: 15 * 60_000 });
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line !== undefined) {
        out += `${e.line}\n`;
        setActive((a) => (a && a.id === id ? { ...a, output: out.slice(-4000) } : a));
        // La página se abre sola la primera vez que sale su dirección.
        const p = pending(out);
        if (p.url && opened.current !== p.url) {
          opened.current = p.url;
          void Linking.openURL(p.url);
        }
        return;
      }
      listener.remove();
      release();
      setActive(null);
      void refresh();
      const tail = plain(out).split('\n').filter(Boolean).slice(-4).join('\n').slice(0, 300);
      if (e.exit !== 0 && e.exit !== 130) Alert.alert('No se pudo iniciar sesión', murioPorSenal(e.exit) ? mensajeDeSalida(SERVICES.find((x) => x.id === service)?.label ?? 'El programa', e.exit, undefined) : tail || 'Inténtalo otra vez.');
      else if (e.exit === 0 && service !== 'github') {
        // El programa terminó sin error pero la sesión puede no haber quedado: antes esto pasaba en silencio y la pantalla seguía igual.
        void runJob(dualCheckScript(service, slot), false, 'Comprobando la sesión…').then((r) => {
          if (parseDualStatus(r.output)[service][slot] === 'ok') return;
          diag('login', 'sin_sesion', { service, slot, exit: e.exit, tail });
          Alert.alert('La sesión no quedó iniciada', `${tail || 'El programa terminó sin mostrar nada.'}\n\nToca «Iniciar sesión» otra vez y, cuando se abra la página, entra y pega el código si te lo pide.`);
        }).catch(() => {});
      }
    });
    try {
      await dejarSitioEnDebian('login');
      await agentStart(id, loginScript(service, slot, useSettings.getState().cuentaTerminal), false);
    } catch (e) {
      listener.remove();
      release();
      setActive(null);
      Alert.alert('No se pudo iniciar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };

  const signOut = (service: Service) =>
    Alert.alert('Cerrar sesión', `Se cierra la sesión de ${SERVICES.find((s) => s.id === service)!.label} en este teléfono. Lo que ya hiciste no se borra.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void runJob(logoutScript(service), false, 'Cerrando sesión…').then(refresh) },
    ]);

  /** Cierra solo esa cuenta (spec 002): la otra sigue igual. */
  const signOutSlot = (service: DualService, slot: Slot, label: string) =>
    Alert.alert('Cerrar sesión', `Se cierra la ${SLOT_LABEL[slot].toLowerCase()} de ${label}. La otra cuenta sigue igual.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: () =>
          void (forgetTerminalCloudKey(), service === 'openrouter' && slot === 'app' ? deleteCloudKey('openrouter') : runJob(dualLogoutScript(service, slot), false, 'Cerrando sesión…'))
            .then(() => {
              if (service === 'antigravity' && slot === 'app') refreshAgents();
              return refresh();
            })
            .catch(() => {}),
      },
    ]);
  const saveKey = async () => {
    if (!keyFor) return;
    const key = keyText.trim();
    if (!validKey(key)) return Alert.alert('Llave no válida', 'Pega la llave completa, sin espacios.');
    try {
      if (keyFor.service === 'openrouter' && keyFor.slot === 'app') await saveCloudKey('openrouter', key);
      else if (!installed) return Alert.alert('Falta Debian', 'Instálalo primero en Explorar → Terminal (se hace una sola vez).');
      else {
        const script = keyFor.service === 'openrouter' ? openrouterTerminalKeyScript(key) : opencodeKeyScript(keyFor.slot, key);
        const r = await runJob(script, false, 'Guardando la llave…');
        forgetTerminalCloudKey();
        if (r.code !== 0) throw new Error(plain(r.output).trim().slice(-200) || `Código ${r.code}`);
        if (keyFor.service === 'opencode') {
          // P069: la llave quedó conectada a OpenCode Go y Zen; el selector vuelve a pedir los modelos (con los de pago).
          olvidarLlavePago();
          void refreshOpenCodeModels().catch(() => {});
          const go = /LLAVE opencode-go 204/.test(r.output);
          Alert.notice(go ? 'Llave guardada: ya salen los modelos de tu plan OpenCode Go' : 'Llave guardada');
        }
      }
      setKeyFor(null);
      setKeyText('');
      await refresh();
    } catch (e) {
      Alert.alert('No se pudo guardar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };
  /** Una cuenta del agente: su estado y sus acciones, solo para ella. */
  const slotRow = (service: DualService, slot: Slot, label: string, onLogin: (() => void) | null, loginLabel?: string) => {
    const st = dual?.[service][slot];
    const writing = keyFor?.service === service && keyFor.slot === slot;
    return (
      <View key={`${service}-${slot}`} style={{ gap: 6, borderTopWidth: 1, borderColor: pal.line, paddingTop: 8 }}>
        <T size={12} weight="semibold">{SLOT_LABEL[slot]}</T>
        <T size={12} tone="muted">{dualLine(st)}</T>
        {writing ? (
          <View style={{ gap: 6 }}>
            <TextInput value={keyText} onChangeText={setKeyText} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="Pega aquí la llave" placeholderTextColor={pal.muted} accessibilityLabel={`Llave de ${label}, ${SLOT_LABEL[slot]}`} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, color: pal.text, fontFamily: fonts.mono }} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Guardar la llave" onPress={() => void saveKey()} />
              <Chip label="Cancelar" soft onPress={() => { setKeyFor(null); setKeyText(''); }} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {onLogin ? <Chip label={loginLabel ?? (st === 'ok' ? 'Entrar con otra cuenta' : 'Iniciar sesión')} soft={st === 'ok'} onPress={onLogin} /> : null}
            {st === 'ok' ? <Chip label="Cerrar sesión" soft onPress={() => signOutSlot(service, slot, label)} /> : null}
          </View>
        )}
      </View>
    );
  };
  const askKey = (service: 'opencode' | 'openrouter', slot: Slot) => {
    setKeyText('');
    setKeyFor({ service, slot });
  };

  const info = active ? pending(active.output) : null;
  /** P097: cada cuenta es una fila plegada con su estado; se abre sola mientras se inicia sesión. */
  const abierta = (id: string, forzar = false) => forzar || !!abiertas[id];
  const alternar = (id: string) => setAbiertas((a) => ({ ...a, [id]: !a[id] }));
  const cabecera = (id: string, emoji: string, titulo: string, resumen: string, forzar = false) => (
    <Pressable onPress={() => alternar(id)} accessibilityRole="button" accessibilityState={{ expanded: abierta(id, forzar) }} accessibilityLabel={`${titulo}. ${resumen}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
      <T size={24}>{emoji}</T>
      <View style={{ flex: 1 }}>
        <T weight="semibold" maxScale={1.3}>{titulo}</T>
        <T size={12} tone="muted" maxScale={1.3}>{resumen}</T>
      </View>
      <T size={14} tone="muted">{abierta(id, forzar) ? '▾' : '▸'}</T>
    </Pressable>
  );
  const chipsCuentas: { id: string; label: string; ok: boolean }[] = [
    ...SERVICES.map((sv) => ({ id: sv.id as string, label: sv.label, ok: status?.[sv.id]?.state === 'ok' })),
    { id: 'openrouter', label: 'OpenRouter', ok: dual?.openrouter.app === 'ok' || dual?.openrouter.terminal === 'ok' },
    { id: 'opencode', label: 'OpenCode', ok: !!oc?.running },
    { id: 'agy', label: 'Antigravity', ok: !!agy?.token },
  ];
  const card = { borderRadius: 20, padding: 14, gap: 8 } as const;

  return (
    <Screen keyboard>
      <BackHeader title="Inicio de sesión" subtitle="Entra una vez y vale para toda la app" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 24, padding: 16, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>TUS CUENTAS</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {chipsCuentas.map((c) => (
              <Chip key={c.id} label={`${c.ok ? '●' : '○'} ${c.label}`} soft={!c.ok} onPress={() => setAbiertas((a) => ({ ...a, [c.id]: true }))} />
            ))}
          </View>
          <Collapsible title="ℹ Cómo funcionan las dos cuentas" open={!!abiertas.ayuda} onToggle={() => alternar('ayuda')}>
            <View style={{ padding: 12, gap: 8 }}>
              <T size={12} tone="muted">Aquí están todas las cuentas. Lo que inicies aquí queda listo para el Taller, Finanzas, «Subir a GitHub», las nubes y lo demás: no hace falta repetirlo en la terminal (la terminal queda para casos excepcionales).</T>
              <T size={12} tone="muted">Claude, Codex, OpenCode, OpenRouter y Antigravity tienen dos cuentas independientes, Cuenta 1 y Cuenta 2. Cuál usa el agente se elige al escogerlo, en el Taller o en el chat general; cuál usa la terminal, aquí, en cada uno.</T>
            </View>
          </Collapsible>
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>CUENTAS DE PROGRAMACIÓN</T>
        {SERVICES.map((s) => {
          const st = status?.[s.id];
          const mine = active?.service === s.id;
          const copy = serviceCopy(s.id, st);
          return (
            <Glass key={s.id} raised style={card}>
              {cabecera(s.id, s.emoji, s.label, s.id === 'github' ? copy.line : `${SLOT_LABEL.app}: ${copy.line}`, mine)}
              {abierta(s.id, mine) ? (<>
              <T size={12} tone="muted">{s.blurb}</T>
              {mine ? <T size={12} weight="semibold">{`Iniciando: ${SLOT_LABEL[active!.slot].toLowerCase()}`}</T> : null}
              {mine && info ? (
                <View style={{ gap: 8, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 10 }}>
                  <PasosEnCurso pasos={pasosDeInicio(info)} />
                  {!info.url && !info.code ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Spinner />
                      <T size={12} tone="muted" style={{ flex: 1 }} numberOfLines={2}>{plain(active!.output).split('\n').filter(Boolean).slice(-1)[0] ?? 'Preparando…'}</T>
                    </View>
                  ) : null}
                  {info.code ? (
                    <View style={{ gap: 4 }}>
                      <T size={12} tone="muted">Escribe este código en la página:</T>
                      <T size={28} weight="bold" selectable style={{ letterSpacing: 3, fontFamily: fonts.mono }}>{info.code}</T>
                      <View style={{ flexDirection: 'row' }}>
                        <Chip label="Copiar el código" soft onPress={() => void Clipboard.setStringAsync(info.code!)} />
                      </View>
                    </View>
                  ) : null}
                  {info.url ? (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <Chip label="Abrir la página" onPress={() => void Linking.openURL(info.url!)} />
                      <Chip label="Copiar la dirección" soft onPress={() => void Clipboard.setStringAsync(info.url!)} />
                    </View>
                  ) : null}
                  {info.needsCode ? (
                    <View style={{ gap: 6 }}>
                      <T size={12} tone="muted">Si la página te muestra un código, pégalo aquí:</T>
                      <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="Código de la página" placeholderTextColor={pal.muted} accessibilityLabel="Código de la página" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: pal.text, fontFamily: fonts.mono }} />
                      <View style={{ flexDirection: 'row' }}>
                        <Chip label="Enviar el código" onPress={() => (code.trim() ? (agentSend(active!.id, code.trim()), setCode('')) : undefined)} />
                      </View>
                    </View>
                  ) : null}
                  <Chip label="Cancelar" soft onPress={() => agentStop(active!.id)} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Chip label={copy.action} soft={st?.state === 'ok'} onPress={() => void start(s.id)} />
                  {st?.state === 'ok' ? <Chip label="Cerrar sesión" soft onPress={() => signOut(s.id)} /> : null}
                </View>
              )}
              {s.id !== 'github' && !mine ? slotRow(s.id, 'terminal', s.label, () => void start(s.id, 'terminal')) : null}
              {s.id !== 'github' ? <TerminalCuenta service={s.id} /> : null}
              </>) : null}
            </Glass>
          );
        })}
        <Glass raised style={card}>
          {cabecera('openrouter', '🔀', 'OpenRouter', 'Muchos modelos con una sola llave (de openrouter.ai/keys).')}
          {abierta('openrouter') ? (<>
          <T size={12} tone="muted">La Cuenta 1 es la de «Llaves de modelos en la nube» (cifrada en el teléfono); la Cuenta 2 se guarda en Debian. En el Taller y el chat general eliges cuál usar al escoger OpenRouter; la terminal usa la Cuenta 2 (queda en `OPENROUTER_API_KEY`), porque la llave cifrada de la 1 no sale de la app.</T>
          {slotRow('openrouter', 'app', 'OpenRouter', () => askKey('openrouter', 'app'), dual?.openrouter.app === 'ok' ? 'Cambiar la llave' : 'Poner la llave')}
          {slotRow('openrouter', 'terminal', 'OpenRouter', () => askKey('openrouter', 'terminal'), dual?.openrouter.terminal === 'ok' ? 'Cambiar la llave' : 'Poner la llave')}
          </>) : null}
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>AGENTES LOCALES · SIN CLAVE</T>
        <Glass raised style={card}>
          {cabecera('opencode', '⬡', 'OpenCode', oc === null ? 'Mirando…' : !installed ? 'Falta Debian' : !oc.installed ? 'No instalado' : oc.running ? `✓ Servidor encendido${oc.port ? ` (puerto ${oc.port})` : ''} · ${oc.count} modelos` : oc.count ? `Apagado · ${oc.count} modelos recordados` : 'Apagado')}
          {abierta('opencode') ? (<>
          <T size={12} tone="muted">Sus modelos gratis, sin clave: corre su servidor propio dentro de tu teléfono y el chat le habla por 127.0.0.1, con una contraseña nueva en cada arranque (no se guarda en el disco).</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {!oc?.installed ? (
              <Chip label={agentBusy === 'opencode' ? 'Instalando…' : 'Instalar'} soft onPress={() => installAgent('opencode')} />
            ) : (
              <Chip label={oc.running ? 'Apagar el servidor' : agentBusy === 'opencode' ? 'Encendiendo…' : 'Encender y ver modelos'} onPress={toggleOpenCode} />
            )}
            {oc?.running ? <Chip label="Ver modelos en el chat" soft onPress={() => router.navigate('/chat')} /> : null}
          </View>
          <T size={12} tone="muted">Los modelos gratis siguen sin clave. Para los de pago no se entra con el correo aquí: entra con tu correo en opencode.ai, crea una clave API y pégala aquí. Cada cuenta lleva su propia llave:</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip label="Abrir opencode.ai para crear la clave" soft onPress={() => void Linking.openURL(OPENCODE_KEY_PAGE)} />
          </View>
          {slotRow('opencode', 'app', 'OpenCode', oc?.installed ? () => askKey('opencode', 'app') : null, dual?.opencode.app === 'ok' ? 'Cambiar la llave de pago' : 'Poner la llave de pago')}
          {slotRow('opencode', 'terminal', 'OpenCode', oc?.installed ? () => askKey('opencode', 'terminal') : null, dual?.opencode.terminal === 'ok' ? 'Cambiar la llave de pago' : 'Poner la llave de pago')}
          <TerminalCuenta service="opencode" />
          </>) : null}
        </Glass>
        <Glass raised style={card}>
          {cabecera('agy', '✦', 'Antigravity', agy === null ? 'Mirando…' : !installed ? 'Falta Debian' : !agy.installed ? 'No instalado: se instala al entrar' : agy.token ? `${SLOT_LABEL.app}: ✓ Conectada con Google${agy.count ? ` · ${agy.count} modelos` : ''}` : `${SLOT_LABEL.app}: sin iniciar sesión`, !!agyActive)}
          {abierta('agy', !!agyActive) ? (<>
          <T size={12} tone="muted">Los modelos de tu cuenta de Google, en modo planificar (conversa y propone; no cambia archivos). Se descarga ≈ 101 MB la primera vez.</T>
          {agyActive ? (
            <View style={{ gap: 8, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 10 }}>
              <PasosEnCurso pasos={pasosDeInicio({ url: agyUrl ?? undefined, needsCode: agyNeedsCode })} />
              {agyUrl ? (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Chip label="Abrir la página" onPress={() => void Linking.openURL(agyUrl)} />
                  <Chip label="Copiar la dirección" soft onPress={() => void Clipboard.setStringAsync(agyUrl)} />
                </View>
              ) : (
                agySlow && !agyNeedsCode ? (
                  <View style={{ gap: 8 }}>
                    <T size={12} style={{ color: pal.ink }}>Se está demorando y Antigravity no mostró la página de Google. Esto es lo último que dijo:</T>
                    <T size={11} tone="muted" selectable numberOfLines={8}>{agyClean.split('\n').map((l) => l.trim()).filter(Boolean).slice(-8).join('\n') || '(no dijo nada)'}</T>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <Chip label="Reintentar" onPress={() => { const slot = agySlotRef.current; cancelAgy(); setTimeout(() => startAgy(slot, true), 800); }} />
                      <Chip label="Entrar desde la terminal" soft onPress={() => { cancelAgy(); router.push('/terminal/agy'); }} />
                    </View>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Spinner />
                    <T size={12} tone="muted" style={{ flex: 1 }} numberOfLines={2}>Preparando la página de Google…</T>
                  </View>
                )
              )}
              {agyNeedsCode ? (
                <View style={{ gap: 6 }}>
                  <T size={12} tone="muted">Pega aquí el código que te dio Google:</T>
                  <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="Código de Google" placeholderTextColor={pal.muted} accessibilityLabel="Código de Google" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: pal.text, fontFamily: fonts.mono }} />
                  <View style={{ flexDirection: 'row' }}>
                    <Chip label="Enviar el código" onPress={sendAgyCode} />
                  </View>
                </View>
              ) : null}
              {agyProblem ? <T size={12} style={{ color: pal.ink }}>{agyProblem}</T> : null}
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Cancelar" soft onPress={cancelAgy} />
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {!agy?.installed ? <Chip label={agentBusy === 'agy' ? 'Instalando…' : 'Instalar Antigravity'} soft onPress={() => installAgent('agy')} /> : null}
              {agy?.installed ? <Chip label={agy.token ? 'Entrar con otra cuenta' : 'Iniciar sesión con Google'} onPress={() => startAgy()} /> : null}
              {agy?.installed && agy.token ? <Chip label={agentBusy === 'agy-models' ? 'Buscando…' : 'Actualizar modelos'} soft onPress={findAgyModels} /> : null}
              {agy?.installed && agy.token ? <Chip label="Cerrar sesión" soft onPress={agySignOut} /> : null}
            </View>
          )}
          {agy?.installed && !agyActive ? slotRow('antigravity', 'terminal', 'Antigravity', () => startAgy('terminal'), dual?.antigravity.terminal === 'ok' ? 'Entrar con otra cuenta' : 'Iniciar sesión con Google') : null}
          {agyActive ? <T size={12} weight="semibold">{`Iniciando: ${SLOT_LABEL[agySlot].toLowerCase()}`}</T> : null}
          {agy?.installed ? <TerminalCuenta service="antigravity" /> : null}
          </>) : null}
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>NUBES DE ARCHIVOS</T>
        <Glass raised style={card}>
          {CLOUDS.map((c) => (
            <T key={c.id} size={13}>{`${clouds?.includes(c.id) ? '✓' : '·'} ${c.label}`}</T>
          ))}
          <T size={12} tone="muted">Sirven para traer material, sincronizar las notas y leer tu Drive. Cada una se conecta en Nubes (Google, OneDrive y Dropbox abren su página; WebDAV pide dirección, usuario y clave).</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Abrir Nubes" onPress={() => router.push('/nubes')} />
          </View>
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>CORREO DEL BANCO</T>
        <Glass raised style={card}>
          <T size={13}>{mail === undefined ? 'Mirando…' : mail ? `✓ ${mail} (Gmail por IMAP)` : '· Sin correo conectado'}</T>
          <T size={12} tone="muted">Para que Finanzas lea los avisos del banco. Se conecta en Finanzas → Más → Correos del banco, con una contraseña de aplicación.</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Abrir Finanzas" onPress={() => router.push('/finanzas')} />
          </View>
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>LLAVES DE MODELOS EN LA NUBE</T>
        <Glass raised style={card}>
          <T size={13}>{keys === null ? 'Mirando…' : keys.length ? `✓ ${keys.join(', ')}` : '· Ninguna llave guardada'}</T>
          <T size={12} tone="muted">Gemini, OpenRouter, NVIDIA, DeepSeek y otros: sirven para el chat, la materia de Drive y los avisos del banco. Se guardan cifradas en el teléfono.</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Abrir las llaves" onPress={() => router.push('/cloud')} />
          </View>
        </Glass>
      </ScrollView>
    </Screen>
  );
}

/** La página donde se crea la clave API de OpenCode (la misma del catálogo de nubes). */
const OPENCODE_KEY_PAGE = CLOUD_COMPANIES.find((c) => c.id === 'opencode')?.keyPage ?? 'https://opencode.ai/auth';

/** La nota bajo «En la terminal usa»: solo nombra el botón de la terminal que tiene ese agente. */
function notaTerminal(service: Exclude<DualService, 'openrouter'>): string {
  const boton = service === 'claude' ? '«Claude»' : service === 'codex' ? '«Codex»' : null;
  return boton ? `Vale para las terminales que abras desde ahora y para el botón ${boton} de la terminal.` : 'Vale para las terminales que abras desde ahora.';
}

/**
 * Spec 002 (corrección A): qué cuenta usa la terminal para este agente. Por defecto la Cuenta 2 (lo de siempre); con la Cuenta 1, el
 * programa se llama tal cual. Al cambiarla se rehacen las funciones de la terminal.
 */
function TerminalCuenta({ service }: { service: Exclude<DualService, 'openrouter'> }) {
  const elegida = useSettings((s) => cuentaTerminalDe(s.cuentaTerminal, service));
  const [busy, setBusy] = useState(false);
  const pick = (slot: Slot) => {
    if (busy || slot === elegida) return;
    setBusy(true);
    void elegirCuentaTerminal(service, slot)
      .then((r) => (r.ok ? undefined : Alert.alert('No se pudo preparar la terminal', r.detail || 'Inténtalo otra vez.')))
      .finally(() => setBusy(false));
  };
  return (
    <View style={{ gap: 6, borderTopWidth: 1, borderColor: 'transparent', paddingTop: 4 }}>
      <T size={12} weight="semibold">{busy ? 'En la terminal: guardando…' : 'En la terminal usa'}</T>
      <Chips values={(['app', 'terminal'] as Slot[]).map((id) => ({ id, label: SLOT_LABEL[id] }))} value={elegida} onPick={pick} />
      <T size={11} tone="muted">{notaTerminal(service)}</T>
    </View>
  );
}
