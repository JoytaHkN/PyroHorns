import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, TextInput, View } from 'react-native';
import { DesktopEngine } from '@/components/desktop-engine';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { ModelWheelPicker } from '@/components/model-wheel';
import {
  DEFAULT_PC_DISTRO,
  MY_PC_MODEL_ID,
  MY_PC_PORT,
  PC_DISTROS,
  TAILSCALE_ANDROID_URL,
  TAILSCALE_PC_IP,
  distroInfo,
  pcCommands,
  pcSteps,
  publicKeyFrom,
  publicKeyScript,
  sshCommand,
  sshTarget,
  type PcDistro,
  type PcNetwork,
} from '@/data/my-pc';
import { runJob } from '@/lib/linux-job';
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
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
          <T weight="semibold">{model === undefined ? 'Buscando tu computador…' : model ? '🟢 Encontrado' : '⚪ Todavía no está conectado'}</T>
          <T size={13} tone="muted">{model ? `Lo tiene listo: ${model}` : 'Sigue los pasos de abajo, uno por uno. No hace falta que entiendas lo que escribes: solo cópialo y pégalo.'}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small label="Comprobar de nuevo" icon="search" onPress={check} />
            {chosen ? <Pill small label="Dejar de usarlo" onPress={() => use(false)} /> : <Pill small primary disabled={!model} label="Usarlo en el chat" onPress={() => use(true)} />}
          </View>
        </Glass>

        <SectionLabel>Tu computador · elige su sistema</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 8 }}>
          <ModelWheelPicker
            title="Sistema"
            searchable={false}
            visibleItems={3}
            options={DISTRO_OPTIONS}
            value={distro}
            onChange={(id) => useSettings.getState().setMyPcDistro(id as PcDistro)}
          />
          <T size={11} tone="muted">Todos los comandos de abajo cambian según lo que elijas aquí.</T>
        </Glass>

        <SectionLabel>{`Paso 1 · Instalar la app en ${info.label} (una sola vez)`}</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>
            {win
              ? 'Abre PowerShell en tu computador: menú Inicio → escribe «PowerShell» y ábrelo (no hace falta como administrador para el paso 1).'
              : 'Abre una terminal en tu computador: búscala en el menú de aplicaciones como «Konsole» o «Terminal» (en muchos escritorios también abre con Ctrl+Alt+T).'}
          </T>
          <T size={13} weight="semibold">1-A · Instalar GitHub CLI e iniciar sesión</T>
          <T size={12} tone="muted">
            {win
              ? 'Pega esta línea y presiona Enter. Instala GitHub CLI con winget (puede pedir permiso a Windows) y después abre el navegador para que entres con tu cuenta de GitHub; solo tienes que confirmar el código que saldrá en pantalla.'
              : 'Pega esta línea y presiona Enter. Va a pedir la contraseña de tu computador (no se ve mientras escribes, es normal). Después va a abrir el navegador para que entres con tu cuenta de GitHub; solo tienes que confirmar el código que saldrá en pantalla.'}
          </T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{cmd.gh}</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Copiar paso 1-A" soft onPress={() => copy(cmd.gh)} />
          </View>
          <T size={13} weight="semibold">1-B · Descargar e instalar PyroHorns</T>
          <T size={12} tone="muted">
            {cmd.appKind === 'exe'
              ? 'Cuando el paso anterior termine, pega esta línea en la misma ventana de PowerShell. Descarga el instalador de PyroHorns y lo ejecuta: queda en el menú Inicio y con un acceso directo en el escritorio, sin pedir permisos de administrador. Si ya la tenías, este mismo comando la actualiza.'
              : cmd.appKind === 'deb'
              ? 'Cuando el paso anterior termine y veas de nuevo el símbolo «$», pega esta línea. Va a descargar el paquete .deb y va a pedir otra vez la contraseña del computador para instalarlo. Si ya tenías PyroHorns instalada, este mismo comando la actualiza.'
              : `Cuando el paso anterior termine y veas de nuevo el símbolo «$», pega esta línea. En ${info.label} la app va en AppImage: queda en tu carpeta personal (~/.local/share/pyrohorns), con su acceso en el menú, sin pedir contraseña. Si ya tenías PyroHorns instalada, este mismo comando la actualiza.`}
          </T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{cmd.app}</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Copiar paso 1-B" soft onPress={() => copy(cmd.app)} />
          </View>
          <T size={13} weight="semibold">1-C · Tailscale en el PC y en el celular</T>
          <T size={12} tone="muted">
            Tailscale es la red privada que deja usar el PC desde el teléfono en cualquier red (datos móviles, otro wifi, fuera de casa),
            sin abrir puertos. El paso 1-B ya lo instala y lo enciende: abre el enlace que muestra y entra con tu cuenta. Si lo saltaste o
            falló, pega esta línea:
          </T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{cmd.tailscale}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Copiar paso 1-C" soft onPress={() => copy(cmd.tailscale)} />
            <Chip label="Solo encenderlo" soft onPress={() => copy(cmd.tailscaleUp)} />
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
        </Glass>

        <SectionLabel>Paso 2 · Abrir PyroHorns en el computador y poner el motor en marcha</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>Abre PyroHorns desde el menú de aplicaciones de tu computador (o escribe «pyrohorns» en la Terminal y presiona Enter).</T>
          <T size={13}>Dentro de la app, ve a <T size={13} weight="semibold">Mi PC → Descargar un modelo</T> y elige uno de la lista.
            El computador soporta modelos mucho más grandes que el teléfono; para empezar, Qwen3 1.7B va rápido en cualquier equipo.
            Si tienes tarjeta gráfica NVIDIA, puedes bajar modelos de 7 GB o más.
          </T>
          <T size={13}>Cuando el modelo esté descargado, tócalo en la lista para que el motor arranque. El indicador debe pasar a 🟢 Motor listo.</T>
          {win ? null : <T size={11} tone="muted">Si la app no aparece en el menú, escribe en la Terminal: <T size={11} style={{ fontFamily: fonts.mono }}>pyrohorns</T></T>}
        </Glass>

        <SectionLabel>Paso 3 · Conectar el teléfono con el computador</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small primary={network === 'tailscale'} label="Cualquier red (Tailscale)" onPress={() => setNetwork('tailscale')} />
            <Pill small primary={network === 'lan'} label="Solo wifi de casa" onPress={() => setNetwork('lan')} />
          </View>
          {network === 'tailscale' ? (
            <View style={{ gap: 8 }}>
              <T size={13}>
                Usa tu PC y el GGUF que tengas cargado desde <T size={13} weight="semibold">cualquier red</T> (datos móviles 4G/5G, otro wifi o fuera de casa), sin abrir puertos en el router.
              </T>
              <T size={13} weight="semibold">3-A · Activar OpenSSH en el PC</T>
              <T size={12} tone="muted">
                {win
                  ? 'En PowerShell como administrador (clic derecho en el menú Inicio → «Terminal (administrador)»). Debe terminar mostrando «Running».'
                  : 'Debe terminar mostrando «active». No uses «tailscale up --ssh» para mantener compatible la llave restringida del paso 4.'}
              </T>
              <T size={11} selectable style={{ fontFamily: fonts.mono }}>{cmd.openssh}</T>
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Copiar 3-A" soft onPress={() => copy(cmd.openssh)} />
              </View>
              <T size={12} tone="muted">Tailscale ya quedó instalado y encendido en el PC y el celular en el paso 1-C (con la misma cuenta en los dos).</T>
              <T size={13} weight="semibold">3-B · Escribe tu usuario y la IP de Tailscale del PC</T>
              <T size={12} tone="muted">
                En la Terminal del PC ejecuta <T size={11} style={{ fontFamily: fonts.mono }}>whoami</T> para el usuario y{' '}
                <T size={11} style={{ fontFamily: fonts.mono }}>{TAILSCALE_PC_IP}</T> para ver la IP privada (empieza por 100…). También sirve el nombre de MagicDNS (<T size={11} style={{ fontFamily: fonts.mono }}>equipo.tail….ts.net</T>).
              </T>
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Copiar tailscale ip -4" soft onPress={() => copy(TAILSCALE_PC_IP)} />
              </View>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <T size={13}>
                El teléfono y el computador deben estar en el mismo wifi de casa. Asegúrate de tener OpenSSH activo en el PC{win ? " (en PowerShell como administrador)" : ""}:
              </T>
              <T size={11} selectable style={{ fontFamily: fonts.mono }}>{cmd.openssh}</T>
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Copiar OpenSSH" soft onPress={() => copy(cmd.openssh)} />
              </View>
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
            Importante: al tocar «Conectar» se va a abrir una pantalla de terminal. Escribe ahí la contraseña del computador
            (no se ve mientras la escribes) y pulsa Enter. No cierres esa pantalla: mientras esté abierta, el teléfono y el
            computador están enlazados. Si la cierras, la conexión se corta y hay que volver a tocar «Conectar».
          </T>
          <T size={11} tone="muted">
            Si al escribir la contraseña sale «Permission denied», revisa que el usuario y la dirección estén bien escritos.
            Si dice «Connection refused», asegúrate de que el motor esté en marcha en el computador (paso 2).
            Si usas Tailscale y no conecta, comprueba que esté encendido en el PC y en el celular con la misma cuenta.
          </T>
        </Glass>

        <SectionLabel>Paso 4 · Opcional: que no pida la contraseña cada vez</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>Si te da lata escribir la contraseña cada vez que conectas, puedes dejar una «llave» guardada para que entre solo.</T>
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label={making ? 'Preparando…' : pub ? 'Mostrar de nuevo' : 'Crear la llave y ver los pasos'} onPress={() => void makeKey()} />
          </View>
          {pub ? (
            <View style={{ gap: 12 }}>
              {pcSteps(pub, user, network, distro).map((step) => (
                <View key={step.title} style={{ gap: 4 }}>
                  <T size={13} weight="semibold">{step.title}</T>
                  <T size={12} tone="muted">{step.note}</T>
                  <T size={11} selectable style={{ fontFamily: fonts.mono }}>{step.command}</T>
                  <View style={{ flexDirection: 'row' }}>
                    <Chip label="Copiar" soft onPress={() => copy(step.command)} />
                  </View>
                </View>
              ))}
              <T size={11} tone="muted">Esta llave vive solo dentro de tu teléfono. Si algún día lo pierdes, borra su línea de ~/.ssh/authorized_keys en el computador (eso se puede pedir a cualquiera que entienda de computadores).</T>
            </View>
          ) : null}
        </Glass>

        {win ? null : <SectionLabel>Waydroid · Probar el APK de PyroHorns en el computador</SectionLabel>}
        {win ? null : (
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>
            Waydroid corre Android directamente dentro de Linux, sin emular nada: el APK se instala y abre igual que en un teléfono real. Es la forma más fiel de probarlo en el computador. Necesita una sesión Wayland (KDE Plasma o GNOME la usan por defecto).
          </T>
          <T size={13} weight="semibold">{`1 · Instalar Waydroid en ${info.label} (una sola vez)`}</T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{cmd.waydroid}</T>
          <Chip label="Copiar" soft onPress={() => copy(cmd.waydroid)} />
          <T size={13} weight="semibold">2 · Arrancar Android</T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{'waydroid session start\nwaydroid show-full-ui'}</T>
          <Chip label="Copiar" soft onPress={() => copy('waydroid session start\nwaydroid show-full-ui')} />
          <T size={13} weight="semibold">3 · Instalar el APK</T>
          <T size={12} tone="muted">Descarga el APK desde GitHub Actions y pega esta línea con la ruta donde lo guardaste:</T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{'waydroid app install /ruta/al/PyroHorns.apk'}</T>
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
