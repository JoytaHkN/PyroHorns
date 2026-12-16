import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { DesktopEngine } from '@/components/desktop-engine';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MY_PC_MODEL_ID, MY_PC_PORT, pcSteps, publicKeyFrom, publicKeyScript, sshCommand, sshTarget } from '@/data/my-pc';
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

const INSTALL_COMMAND = 'sudo apt-get install -y git gh && gh auth login && git clone https://github.com/JoytaHkN/PyroHorns.git && cd PyroHorns && sh kubuntu/instalar-app.sh';

function MiPc() {
  const pal = usePalette();
  const [model, setModel] = useState<string | null | undefined>(undefined);
  const [target, setTarget] = useState('');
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
    if (!t) return Alert.alert('Revisa la dirección', 'Escríbela como usuario@dirección, por ejemplo ana@192.168.1.5.');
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
  const copy = (text: string) => void Clipboard.setStringAsync(text).then(() => Alert.alert('Copiado', 'Pégalo en una terminal del PC.'));

  return (
    <Screen>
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

        <SectionLabel>Paso 1 · Instalar la app en tu computador (una sola vez)</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>
            Abre una «Terminal» en tu computador (en Ubuntu o Kubuntu: busca «Terminal» en el menú de aplicaciones, como buscarías cualquier
            otro programa). Pega esta línea completa y presiona Enter:
          </T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{INSTALL_COMMAND}</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Copiar" soft onPress={() => copy(INSTALL_COMMAND)} />
          </View>
          <T size={12} tone="muted">
            Va a pedir tu contraseña del computador y, después, va a abrir una página para que entres con tu cuenta de GitHub (igual que
            cuando lo hiciste en el teléfono). Cuando termine, PyroHorns va a quedar instalada ahí. Si alguna vez sale una nueva versión,
            vuelve a pegar la misma línea para actualizarla.
          </T>
        </Glass>

        <SectionLabel>Paso 2 · Abrirla y elegir un modelo</SectionLabel>
        <Group>
          <Item first icon="box" title="Abre PyroHorns desde el menú de aplicaciones de tu computador" subtitle="Elige un modelo para chatear, igual que en el teléfono" />
        </Group>

        <SectionLabel>Paso 3 · Conectar el teléfono con el computador</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>Ambos deben estar en el mismo wifi de tu casa. Escribe aquí el usuario y la dirección de tu computador:</T>
          <TextInput value={target} onChangeText={setTarget} autoCapitalize="none" autoCorrect={false} placeholder="usuario@192.168.1.5" accessibilityLabel="Usuario y dirección del PC" placeholderTextColor={pal.muted} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui }} />
          <T size={11} tone="muted">¿No sabes cuál es? En el computador, en la Terminal, escribe «whoami» para tu usuario y «hostname -I» para la dirección.</T>
          <View style={{ flexDirection: 'row' }}>
            <Pill small label="Conectar" onPress={tunnel} />
          </View>
          <T size={11} tone="muted">Va a pedir la contraseña de tu computador en una pantalla de terminal. Escríbela y deja esa pantalla abierta mientras uses «Mi PC».</T>
        </Glass>

        <SectionLabel>Paso 4 · Opcional: que no pida la contraseña cada vez</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>Si te da lata escribir la contraseña cada vez que conectas, puedes dejar una «llave» guardada para que entre solo.</T>
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label={making ? 'Preparando…' : pub ? 'Mostrar de nuevo' : 'Crear la llave y ver los pasos'} onPress={() => void makeKey()} />
          </View>
          {pub ? (
            <View style={{ gap: 12 }}>
              {pcSteps(pub, user).map((step) => (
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

        <SectionLabel>Waydroid · Probar el APK de PyroHorns en el computador</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>
            Waydroid corre Android directamente dentro de Kubuntu, sin emular nada: el APK se instala y abre igual que en un teléfono real. Es la forma más fiel de probarlo en el computador.
          </T>
          <T size={13} weight="semibold">1 · Instalar Waydroid (una sola vez)</T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{'sudo apt install waydroid\nsudo waydroid init'}</T>
          <Chip label="Copiar" soft onPress={() => copy('sudo apt install waydroid\nsudo waydroid init')} />
          <T size={13} weight="semibold">2 · Arrancar Android</T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{'waydroid session start\nwaydroid show-full-ui'}</T>
          <Chip label="Copiar" soft onPress={() => copy('waydroid session start\nwaydroid show-full-ui')} />
          <T size={13} weight="semibold">3 · Instalar el APK</T>
          <T size={12} tone="muted">Descarga el APK desde GitHub (Ajustes → Compilaciones) y pega esta línea con la ruta donde lo guardaste:</T>
          <T size={11} selectable style={{ fontFamily: fonts.mono }}>{'waydroid app install /ruta/al/PyroHorns.apk'}</T>
          <T size={11} tone="muted">Si Waydroid no arranca, asegúrate de tener el módulo del kernel: en Kubuntu 24.04 ya viene; en versiones anteriores puede necesitar «sudo modprobe binder_linux».</T>
        </Glass>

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
