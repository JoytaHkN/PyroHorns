import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { DesktopEngine } from '@/components/desktop-engine';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MY_PC_MODEL_ID, MY_PC_PORT, sshCommand, sshTarget } from '@/data/my-pc';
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
      </ScrollView>
    </Screen>
  );
}
