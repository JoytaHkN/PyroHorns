import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, TextInput, View } from 'react-native';
import { DesktopEngine } from '@/components/desktop-engine';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { AvanceGuia, Comando, PasoTarjeta, SubPaso, useHechos } from '@/components/pasos';
import { AnilloMeta } from '@/components/meta-viva';
import { pasoActual } from '@/lib/guias';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import {
  DEFAULT_PC_DISTRO,
  MY_PC_MODEL_ID,
  MY_PC_PORT,
  PC_DISTROS,
  RUSTDESK_FDROID_URL,
  RUSTDESK_PLAY_URL,
  RUSTDESK_PORT,
  TAILSCALE_ANDROID_URL,
  TAILSCALE_PC_IP,
  distroInfo,
  pcCommands,
  pcHost,
  pcSteps,
  publicKeyFrom,
  publicKeyScript,
  remoteHost,
  rustdeskCommands,
  sshCommand,
  sshTarget,
  type PcDistro,
  type PcNetwork,
} from '@/data/my-pc';
import { runJob } from '@/lib/linux-job';
import { abrirPantallaPc, rustdeskInstalado } from '@/lib/pantalla-pc';
import { desktop } from '@/lib/desktop';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

/** ¿Responde el motor del PC? Devuelve el nombre del modelo que tiene cargado, o null. */
async function probe(): Promise<string | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 3000);
  try {
    const response = await fetch(`http://127.0.0.1:${MY_PC_PORT}/v1/models`, { signal: abort.signal });
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: { id?: string }[] };
    return json.data?.[0]?.id?.split('/').pop() ?? 'modelo';
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Usar la potencia de tu computador desde el teléfono. */
export default function MiPcScreen() {
  return desktop ? <DesktopEngine /> : <MiPc />;
}

/** Las distribuciones para la rueda, en el orden pedido (CachyOS primero). */
const DISTRO_OPTIONS = PC_DISTROS.map((d) => ({ id: d.id, label: d.label, hint: d.hint }));

/** P056: la guía de Mi PC con el estilo de las lecciones (avance, pasos marcables y comandos en su recuadro). Los pasos 4 y 5 son opcionales. */
const GUIA = 'mi-pc';
const OPCIONALES = [5];
const WAYDROID_ARRANCAR = 'waydroid session start\nwaydroid show-full-ui';
const WAYDROID_APK = 'waydroid app install /ruta/al/PyroHorns.apk';

function MiPc() {
  const pal = usePalette();
  const [model, setModel] = useState<string | null | undefined>(undefined);
  const network = (useSettings((s) => s.myPcNetwork) ?? 'tailscale') as PcNetwork;
  const target = useSettings((s) => s.myPcTargets?.[network] ?? '');
  const setNetwork = (next: PcNetwork) => useSettings.getState().setMyPcNetwork(next);
  const setTarget = (text: string) => useSettings.getState().setMyPcTarget(network, text);
  const distro = (useSettings((s) => s.myPcDistro) ?? DEFAULT_PC_DISTRO) as PcDistro;
  const info = distroInfo(distro);
  const cmd = pcCommands(distro);
  const win = info.family === 'windows';
  const titulos = [
    `Instalar la app en ${info.label}`,
    'Abrir PyroHorns en el computador y poner el motor en marcha',
    'Conectar el teléfono con el computador',
    'Autorizar la llave del teléfono en el PC',
    'Ver y manejar la pantalla del PC',
  ];
  const rd = rustdeskCommands(distro);
  const targets = useSettings((s) => s.myPcTargets);
  const manualHost = useSettings((s) => s.myPcRemoteHost ?? '');
  const host = remoteHost(manualHost, targets);
  const [rdInstalled, setRdInstalled] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    const look = () => void rustdeskInstalado().then(setRdInstalled);
    look();
    // Al volver de F-Droid o Play Store se mira otra vez.
    const sub = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => sub.remove();
  }, []);
  const hechos = useHechos(GUIA);
  const obligatorios = titulos.map((_, i) => i + 1).filter((n) => !OPCIONALES.includes(n));
  const hechosObl = obligatorios.filter((n) => hechos.includes(n)).length;
  const actual = pasoActual(hechos, titulos.length, OPCIONALES);
  const [pub, setPub] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const chosen = useSettings((s) => s.modelOverride) === MY_PC_MODEL_ID;
  const check = () => {
    setModel(undefined);
    void probe().then(setModel);
  };
  useEffect(check, []);

  const use = (on: boolean) => {
    useSettings.getState().setModelOverride(on ? MY_PC_MODEL_ID : null);
    if (on) router.navigate('/chat');
  };
  const tunnel = () => {
    const t = sshTarget(target);
    if (!t) return Alert.alert('Revisa la dirección', network === 'tailscale' ? 'Escríbela como usuario@100.x.y.z (o usuario@equipo.tail….ts.net).' : 'Escríbela como usuario@dirección, por ejemplo ana@192.168.1.5.');
    terminalQueue('debian#mipc', `${sshCommand(t)}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'mipc' } });
  };

  /** Crea la llave del túnel (si falta) dentro del Debian de la app y la muestra. */
  const makeKey = async () => {
    if (making) return;
    setMaking(true);
    try {
      const { code, output } = await runJob(publicKeyScript(), false, 'Preparando la llave…');
      const key = publicKeyFrom(output);
      if (code !== 0 || !key) return Alert.alert('No se pudo crear la llave', 'Hace falta Debian instalado (menú → Terminal). ' + output.split('\n').slice(-3).join(' ').slice(0, 160));
      setPub(key);
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    } finally {
      setMaking(false);
    }
  };
  const user = sshTarget(target)?.split('@')[0] ?? 'USUARIO';
  const copy = (text: string) => void Clipboard.setStringAsync(text).then(() => Alert.notice('Copiado', 'Pégalo en una terminal del PC.'));

  return (
    <Screen keyboard>
      <BackHeader title="Mi PC" subtitle="Usa el computador de tu casa para que el chat piense más rápido y más grande" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {/* P097: manda el estado y el siguiente paso; el sistema va en una tira. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>ESTADO</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <AnilloMeta percent={Math.round((hechosObl / obligatorios.length) * 100)} size={62} stroke={7} label={`${hechosObl}/${obligatorios.length}`} />
            <View style={{ flex: 1 }}>
              <T size={16} weight="bold" maxScale={1.3}>{model === undefined ? 'Buscando tu computador…' : model ? '🟢 Encontrado' : '⚪ Todavía no está conectado'}</T>
              <T size={12} tone="muted" maxScale={1.3}>{model ? `Lo tiene listo: ${model}` : actual ? `Vas en el paso ${actual} · ${hechosObl} de ${obligatorios.length} necesarios listos${titulos.length > obligatorios.length ? ` (+${titulos.length - obligatorios.length} opcional${titulos.length - obligatorios.length > 1 ? 'es' : ''})` : ''} · ${info.label}` : `Pasos listos · ${info.label}`}</T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small label="Comprobar de nuevo" icon="search" onPress={check} />
            {chosen ? <Pill small label="Dejar de usarlo" onPress={() => use(false)} /> : <Pill small primary disabled={!model} label="Usarlo en el chat" onPress={() => use(true)} />}
          </View>
        </Glass>

        <SectionLabel>Tu computador · elige su sistema</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {DISTRO_OPTIONS.map((d) => (
            <Chip key={d.id} label={d.label} soft={d.id !== distro} onPress={() => useSettings.getState().setMyPcDistro(d.id as PcDistro)} />
          ))}
        </ScrollView>
        <T size={11} tone="muted">Todos los comandos de abajo cambian según lo que elijas aquí.</T>

        <AvanceGuia guia={GUIA} titulos={titulos} opcionales={OPCIONALES} />

        <PasoTarjeta soloActual guia={GUIA} n={1} total={titulos.length} opcionales={OPCIONALES} titulo={titulos[0]!} detalle="Una sola vez">
          <T size={13}>
            {win
              ? 'Abre PowerShell en tu computador: menú Inicio → escribe «PowerShell» y ábrelo (no hace falta como administrador para el paso 1).'
              : 'Abre una terminal en tu computador: búscala en el menú de aplicaciones como «Konsole» o «Terminal» (en muchos escritorios también abre con Ctrl+Alt+T).'}
          </T>
          <SubPaso id="1-A" titulo="Instalar GitHub CLI e iniciar sesión" />
          <T size={12} tone="muted">
            {win
              ? 'Pega esta línea y presiona Enter. Instala GitHub CLI con winget (puede pedir permiso a Windows) y después abre el navegador para que entres con tu cuenta de GitHub; solo tienes que confirmar el código que saldrá en pantalla.'
              : 'Pega esta línea y presiona Enter. Va a pedir la contraseña de tu computador (no se ve mientras escribes, es normal). Después va a abrir el navegador para que entres con tu cuenta de GitHub; solo tienes que confirmar el código que saldrá en pantalla.'}
          </T>
          <Comando texto={cmd.gh} onCopiar={() => copy(cmd.gh)} etiqueta="Copiar 1-A" />
          <SubPaso id="1-B" titulo="Descargar e instalar PyroHorns" />
          <T size={12} tone="muted">
            {cmd.appKind === 'exe'
              ? 'Cuando el paso anterior termine, pega esta línea en la misma ventana de PowerShell. Descarga el instalador de PyroHorns y lo ejecuta: queda en el menú Inicio y con un acceso directo en el escritorio, sin pedir permisos de administrador. Si ya la tenías, este mismo comando la actualiza.'
              : cmd.appKind === 'deb'
              ? 'Cuando el paso anterior termine y veas de nuevo el símbolo «$», pega esta línea. Va a descargar el paquete .deb y va a pedir otra vez la contraseña del computador para instalarlo. Si ya tenías PyroHorns instalada, este mismo comando la actualiza.'
              : `Cuando el paso anterior termine y veas de nuevo el símbolo «$», pega esta línea. En ${info.label} la app va en AppImage: queda en tu carpeta personal (~/.local/share/pyrohorns), con su acceso en el menú, sin pedir contraseña. Si ya tenías PyroHorns instalada, este mismo comando la actualiza.`}
          </T>
          <Comando texto={cmd.app} onCopiar={() => copy(cmd.app)} etiqueta="Copiar 1-B" />
          <SubPaso id="1-C" titulo="Tailscale en el PC y en el celular" />
          <T size={12} tone="muted">
            Tailscale es la red privada que deja usar el PC desde el teléfono en cualquier red (datos móviles, otro wifi, fuera de casa),
            sin abrir puertos. El paso 1-B ya lo instala y lo enciende: abre el enlace que muestra y entra con tu cuenta. Si lo saltaste o
            falló, pega esta línea:
          </T>
          <Comando texto={cmd.tailscale} onCopiar={() => copy(cmd.tailscale)} etiqueta="Copiar 1-C" />
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Copiar solo «encenderlo»" soft onPress={() => copy(cmd.tailscaleUp)} />
          </View>
          <T size={12} tone="muted">
            En el celular instala la app oficial de Tailscale, entra con la <T size={12} weight="semibold">misma cuenta</T> y enciéndela.
            Android solo deja una VPN activa a la vez: si usas la VPN WireGuard de PyroHorns, se pausará mientras Tailscale esté encendido.
          </T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Descargar Tailscale para Android" soft onPress={() => void Linking.openURL(TAILSCALE_ANDROID_URL)} />
          </View>
          <T size={11} tone="muted">
            Si en cualquier momento la Terminal dice «Error: not logged in», repite el paso 1-A. Si dice «ya está instalada»
            y quieres la última versión de todas formas, vuelve a pegar 1-B.
          </T>
        </PasoTarjeta>

        <PasoTarjeta soloActual guia={GUIA} n={2} total={titulos.length} opcionales={OPCIONALES} titulo={titulos[1]!}>
          <T size={13}>Abre PyroHorns desde el menú de aplicaciones de tu computador (o escribe «pyrohorns» en la Terminal y presiona Enter).</T>
          <T size={13}>Dentro de la app, ve a <T size={13} weight="semibold">Mi PC → Descargar un modelo</T> y elige uno de la lista.
            El computador soporta modelos mucho más grandes que el teléfono; para empezar, Qwen3 1.7B va rápido en cualquier equipo.
            Si tienes tarjeta gráfica NVIDIA, puedes bajar modelos de 7 GB o más.
          </T>
          <T size={13}>Cuando el modelo esté descargado, tócalo en la lista para que el motor arranque. El indicador debe pasar a 🟢 Motor listo.</T>
          {win ? null : <T size={11} tone="muted">Si la app no aparece en el menú, escribe en la Terminal: <T size={11} style={{ fontFamily: fonts.mono }}>pyrohorns</T></T>}
        </PasoTarjeta>

        <PasoTarjeta soloActual guia={GUIA} n={3} total={titulos.length} opcionales={OPCIONALES} titulo={titulos[2]!}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small primary={network === 'tailscale'} label="Cualquier red (Tailscale)" onPress={() => setNetwork('tailscale')} />
            <Pill small primary={network === 'lan'} label="Solo wifi de casa" onPress={() => setNetwork('lan')} />
          </View>
          {network === 'tailscale' ? (
            <View style={{ gap: 8 }}>
              <T size={13}>
                Usa tu PC y el GGUF que tengas cargado desde <T size={13} weight="semibold">cualquier red</T> (datos móviles 4G/5G, otro wifi o fuera de casa), sin abrir puertos en el router.
              </T>
              <SubPaso id="3-A" titulo="Activar OpenSSH en el PC" />
              <T size={12} tone="muted">
                {win
                  ? 'En PowerShell como administrador (clic derecho en el menú Inicio → «Terminal (administrador)»). Debe terminar mostrando «Running».'
                  : 'Debe terminar mostrando «active». No uses «tailscale up --ssh» para mantener compatible la llave restringida del paso 4.'}
              </T>
              <Comando texto={cmd.openssh} onCopiar={() => copy(cmd.openssh)} etiqueta="Copiar 3-A" />
              <T size={12} tone="muted">Tailscale ya quedó instalado y encendido en el PC y el celular en el paso 1-C (con la misma cuenta en los dos).</T>
              <SubPaso id="3-B" titulo="Escribe tu usuario y la IP de Tailscale del PC" />
              <T size={12} tone="muted">
                En la Terminal del PC ejecuta <T size={11} style={{ fontFamily: fonts.mono }}>whoami</T> para el usuario y{' '}
                <T size={11} style={{ fontFamily: fonts.mono }}>{TAILSCALE_PC_IP}</T> para ver la IP privada (empieza por 100…). También sirve el nombre de MagicDNS (<T size={11} style={{ fontFamily: fonts.mono }}>equipo.tail….ts.net</T>).
              </T>
              <Comando texto={TAILSCALE_PC_IP} onCopiar={() => copy(TAILSCALE_PC_IP)} />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <T size={13}>
                El teléfono y el computador deben estar en el mismo wifi de casa. Asegúrate de tener OpenSSH activo en el PC{win ? " (en PowerShell como administrador)" : ""}:
              </T>
              <Comando texto={cmd.openssh} onCopiar={() => copy(cmd.openssh)} />
              <T size={11} tone="muted">
                ¿No sabes tu usuario o IP? En la Terminal del computador escribe <T size={11} style={{ fontFamily: fonts.mono }}>whoami</T> para ver el usuario
                y <T size={11} style={{ fontFamily: fonts.mono }}>{cmd.lanIp}</T> para ver la dirección IP (el número que empieza por 192.168…, sin el «/24» del final).
              </T>
            </View>
          )}
          <TextInput
            value={target}
            onChangeText={setTarget}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={network === 'tailscale' ? 'usuario@100.64.0.10' : 'usuario@192.168.1.5'}
            accessibilityLabel="Usuario y dirección del PC"
            placeholderTextColor={pal.muted}
            style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui }}
          />
          <View style={{ flexDirection: 'row' }}>
            <Pill small label="Conectar" onPress={tunnel} />
          </View>
          <T size={12} tone="muted" weight="semibold">
            Importante: el túnel entra solo con la llave del teléfono (no usa contraseña), así que antes haz el paso 4 una vez.
            Al tocar «Conectar» se abre una pantalla de terminal: si es la primera vez, compara la huella del PC y escribe yes.
            No cierres esa pantalla: mientras esté abierta, el teléfono y el computador están enlazados. Si la cierras, la
            conexión se corta y hay que volver a tocar «Conectar».
          </T>
          <T size={11} tone="muted">
            Si sale «Permission denied», al PC le falta la llave de este teléfono (paso 4) o el usuario no es el del PC (en el PC: whoami).
            Si dice «Connection refused», asegúrate de que el motor esté en marcha en el computador (paso 2).
            Si usas Tailscale y no conecta, comprueba que esté encendido en el PC y en el celular con la misma cuenta.
          </T>
        </PasoTarjeta>

        <PasoTarjeta soloActual guia={GUIA} n={4} total={titulos.length} opcionales={OPCIONALES} titulo={titulos[3]!} detalle="Necesario">
          <T size={13}>El túnel entra solo con una «llave» de este teléfono: se crea aquí y se instala una vez en el PC con los pasos de abajo. Sin ella no conecta.</T>
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label={making ? 'Preparando…' : pub ? 'Mostrar de nuevo' : 'Crear la llave y ver los pasos'} onPress={() => void makeKey()} />
          </View>
          {pub ? (
            <View style={{ gap: 12 }}>
              {pcSteps(pub, user, network, distro).map((step, i) => (
                <View key={step.title} style={{ gap: 4 }}>
                  <SubPaso id={/^\d+/.exec(step.title)?.[0] ?? String(i + 1)} titulo={step.title.replace(/^\d+\s*·\s*/, '')} />
                  <T size={12} tone="muted">{step.note}</T>
                  <Comando texto={step.command} onCopiar={() => copy(step.command)} />
                </View>
              ))}
              <T size={11} tone="muted">Esta llave vive solo dentro de tu teléfono. Si algún día lo pierdes, borra su línea de ~/.ssh/authorized_keys en el computador (eso se puede pedir a cualquiera que entienda de computadores).</T>
            </View>
          ) : null}
        </PasoTarjeta>

        <PasoTarjeta soloActual guia={GUIA} n={5} total={titulos.length} opcionales={OPCIONALES} titulo={titulos[4]!} detalle="Opcional · con RustDesk">
          <T size={13}>
            Mira y maneja el escritorio del computador desde el teléfono, en cualquier red. Usa RustDesk, gratis y de código abierto: se instala
            su app oficial en los dos equipos y va directo por tu red privada de Tailscale, sin pasar por servidores públicos ni abrir puertos.
          </T>
          <SubPaso id="5-A" titulo={`Instalar RustDesk en ${info.label}`} />
          <T size={12} tone="muted">
            {win
              ? 'Pega esta línea en PowerShell (instala RustDesk con winget).'
              : info.family === 'pacman'
              ? `Pega esta línea en la terminal: ${info.label} trae RustDesk en su repositorio oficial. Pedirá la contraseña del computador.`
              : 'Pega esta línea en la terminal: instala RustDesk desde Flathub. Pedirá la contraseña del computador para instalar Flatpak si falta.'}
          </T>
          <Comando texto={rd.install} onCopiar={() => copy(rd.install)} etiqueta="Copiar 5-A" />
          <T size={12} tone="muted">
            Después abre RustDesk en el PC → Ajustes → Seguridad → «Desbloquear la configuración de seguridad» y activa{' '}
            <T size={12} weight="semibold">«Habilitar acceso directo por IP»</T> (Enable direct IP access, puerto {RUSTDESK_PORT}). En la misma página pon
            una <T size={12} weight="semibold">contraseña permanente</T>: es la que escribirás en el teléfono.
          </T>
          {win ? null : (
            <T size={11} tone="muted">
              En una sesión Wayland (KDE Plasma 6 por defecto) el PC pide permiso para compartir la pantalla: acéptalo y marca que lo recuerde. Si te
              lo vuelve a pedir cada vez, entra al PC con la sesión «Plasma (X11)».
            </T>
          )}
          <SubPaso id="5-B" titulo="Instalar RustDesk en este teléfono" />
          <T size={12} tone="muted">
            {rdInstalled === undefined ? 'Mirando si ya está…' : rdInstalled ? '🟢 RustDesk ya está instalado en el teléfono.' : '⚪ RustDesk aún no está en el teléfono.'}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Instalar desde F-Droid" soft onPress={() => void Linking.openURL(RUSTDESK_FDROID_URL)} />
            <Chip label="Instalar desde Play Store" soft onPress={() => void Linking.openURL(RUSTDESK_PLAY_URL)} />
          </View>
          <SubPaso id="5-C" titulo="Conectar por Tailscale" />
          <T size={12} tone="muted">
            {pcHost(targets?.tailscale) && !manualHost.trim()
              ? 'Se usa la dirección de Tailscale que escribiste en el paso 3. Si es otra, escríbela aquí:'
              : `Escribe la dirección de Tailscale del PC (en su terminal: ${TAILSCALE_PC_IP}; empieza por 100…). También sirve el nombre de MagicDNS.`}
          </T>
          <TextInput
            value={manualHost}
            onChangeText={(text) => useSettings.getState().setMyPcRemoteHost(text)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder={pcHost(targets?.tailscale) ?? '100.64.0.10'}
            accessibilityLabel="Dirección del PC para RustDesk"
            placeholderTextColor={pal.muted}
            style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.mono }}
          />
          {manualHost.trim() && !pcHost(manualHost) ? <T size={11} tone="muted">Revisa la dirección: solo números, letras, puntos y guiones (sin usuario@).</T> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small primary disabled={!host} label="🖥 Abrir RustDesk con mi PC" onPress={() => void abrirPantallaPc()} />
            {host ? <Chip label="Copiar la dirección" soft onPress={() => void Clipboard.setStringAsync(host).then(() => Alert.notice('Copiado'))} /> : null}
          </View>
          <T size={12} tone="muted">
            RustDesk se abre ya conectando a {host ?? 'tu PC'}: escribe la contraseña permanente y listo. Tailscale debe estar encendido en el PC y en
            el teléfono. También está en Explorar → Conectividad → «Ver la pantalla del PC».
          </T>
          <T size={11} tone="muted">Si no conecta y usas cortafuegos en el PC{win ? ' (PowerShell como administrador)' : ''}, deja entrar RustDesk solo desde Tailscale:</T>
          <Comando texto={rd.firewall} onCopiar={() => copy(rd.firewall)} />
        </PasoTarjeta>

        {win ? null : <SectionLabel>Waydroid · Probar el APK de PyroHorns en el computador</SectionLabel>}
        {win ? null : (
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>
            Waydroid corre Android directamente dentro de Linux, sin emular nada: el APK se instala y abre igual que en un teléfono real. Es la forma más fiel de probarlo en el computador. Necesita una sesión Wayland (KDE Plasma o GNOME la usan por defecto).
          </T>
          <SubPaso id="1" titulo={`Instalar Waydroid en ${info.label} (una sola vez)`} />
          <Comando texto={cmd.waydroid} onCopiar={() => copy(cmd.waydroid)} />
          <SubPaso id="2" titulo="Arrancar Android" />
          <Comando texto={WAYDROID_ARRANCAR} onCopiar={() => copy(WAYDROID_ARRANCAR)} />
          <SubPaso id="3" titulo="Instalar el APK" />
          <T size={12} tone="muted">Descarga el APK desde GitHub Actions y pega esta línea con la ruta donde lo guardaste:</T>
          <Comando texto={WAYDROID_APK} onCopiar={() => copy(WAYDROID_APK)} />
          <T size={11} tone="muted">
            {info.family === 'pacman'
              ? 'Si Waydroid no arranca, falta el módulo «binder» del kernel: el kernel de CachyOS y linux-zen ya lo traen; con otro kernel, instala linux-zen o mira «Waydroid» en la wiki de Arch.'
              : 'Si Waydroid no arranca, asegúrate de tener el módulo «binder» del kernel: los kernels recientes ya lo traen; en versiones antiguas puede necesitar «sudo modprobe binder_linux».'}
          </T>
        </Glass>
        )}

        <Collapsible title="Avanzado (solo si sabes de computadores)" detail="Cable, depuración inalámbrica y arrancarlo sin la app" open={advanced} onToggle={() => setAdvanced((v) => !v)}>
          <Group>
            <Item first icon="remote" title="Con cable o depuración inalámbrica" subtitle="En el PC: sh kubuntu/conectar.sh" />
            <Item icon="box" title="Arrancar el motor sin abrir la app" subtitle="sh kubuntu/motor.sh ruta/al/modelo.gguf" />
          </Group>
        </Collapsible>
      </ScrollView>
    </Screen>
  );
}
