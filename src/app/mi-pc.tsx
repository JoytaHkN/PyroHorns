import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { DesktopEngine } from '@/components/desktop-engine';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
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

function MiPc() {
  const pal = usePalette();
  const [model, setModel] = useState<string | null | undefined>(undefined);
  const [target, setTarget] = useState('');
  const [pub, setPub] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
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
      <BackHeader title="Mi PC" subtitle="La potencia de tu Kubuntu en el teléfono" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
          <T weight="semibold">{model === undefined ? 'Buscando tu PC…' : model ? '🟢 Conectado' : '⚪ Sin conexión'}</T>
          <T size={13} tone="muted">{model ? `Modelo cargado: ${model}` : 'Arranca el motor en el PC y conéctalo por cable o por SSH.'}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small label="Comprobar" icon="search" onPress={check} />
            {chosen ? <Pill small label="Volver al teléfono" onPress={() => use(false)} /> : <Pill small primary disabled={!model} label="Usar en el chat" onPress={() => use(true)} />}
          </View>
        </Glass>
        <SectionLabel>1 · En el PC (una vez)</SectionLabel>
        <Group>
          <Item first icon="box" title="Abre PyroHorns en el PC y elige un modelo" subtitle="O sin la app: sh kubuntu/motor.sh ruta/al/modelo.gguf" />
        </Group>
        <SectionLabel>2 · Conectar</SectionLabel>
        <Group>
          <Item first icon="remote" title="Con cable o depuración inalámbrica" subtitle="En el PC: sh kubuntu/conectar.sh" />
        </Group>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>Por wifi, con SSH (el PC necesita tener el servidor SSH instalado):</T>
          <TextInput value={target} onChangeText={setTarget} autoCapitalize="none" autoCorrect={false} placeholder="usuario@192.168.1.5" accessibilityLabel="Usuario y dirección del PC" placeholderTextColor={pal.muted} style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui }} />
          <View style={{ flexDirection: 'row' }}>
            <Pill small label="Abrir el túnel" onPress={tunnel} />
          </View>
          <T size={11} tone="muted">La contraseña la escribes tú en la terminal. Deja esa sesión abierta mientras uses Mi PC.</T>
        </Glass>
        <SectionLabel>3 · Cerrar la conexión (recomendado)</SectionLabel>
        <Glass raised style={{ borderRadius: 22, padding: 12, gap: 10 }}>
          <T size={13}>El túnel ya sale con una llave propia, solo por 127.0.0.1, con latido y sin terminal en el PC. Para que además entre sin contraseña y el PC quede cerrado, instala la llave del teléfono allí:</T>
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label={making ? 'Preparando…' : pub ? 'Mostrar de nuevo' : 'Crear mi llave y ver los pasos'} onPress={() => void makeKey()} />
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
              <T size={11} tone="muted">La llave del teléfono vive solo dentro del Debian de la app. Si algún día pierdes el teléfono, borra su línea de ~/.ssh/authorized_keys en el PC.</T>
            </View>
          ) : null}
        </Glass>
      </ScrollView>
    </Screen>
  );
}
