/** Servidores MCP de un proyecto del Taller: hoy los lee Claude Code (`.mcp.json`); los otros agentes pueden no usarlos. */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Group, Item } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { hostPath } from '@/lib/attachments';
import { errorSummary } from '@/lib/log';
import { parseMcpConfig, serializeMcpConfig, type McpServer } from '@/lib/mcp-config';
import { readMcpFile, writeMcpFile } from '@/lib/mcp-servers';

const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

/** «CLAVE=valor» por línea → objeto; líneas sin «=» o vacías se ignoran. */
function parseEnvLines(text: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf('=');
    if (i <= 0) continue;
    const key = line.slice(0, i).trim();
    if (key) env[key] = line.slice(i + 1).trim();
  }
  return env;
}
export default function McpServidoresScreen() {
  const { path = '', name = '' } = useLocalSearchParams<{ path: string; name?: string }>();
  const root = hostPath(path, linuxState('debian').workspace);
  const [servers, setServers] = useState<McpServer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [sName, setSName] = useState('');
  const [sCommand, setSCommand] = useState('');
  const [sArgs, setSArgs] = useState('');
  const [sEnv, setSEnv] = useState('');

  const load = useCallback(() => {
    readMcpFile(root)
      .then((text) => setServers(parseMcpConfig(text)))
      .catch(fail)
      .finally(() => setLoaded(true));
  }, [root]);
  useEffect(load, [load]);

  const save = (next: McpServer[]) =>
    writeMcpFile(root, serializeMcpConfig(next))
      .then(() => setServers(next))
      .catch(fail);

  const remove = (s: McpServer) =>
    Alert.alert(`¿Quitar «${s.name}»?`, 'El agente ya no podrá usar esta herramienta.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => void save(servers.filter((x) => x.name !== s.name)) },
    ]);

  const resetForm = () => {
    setSName('');
    setSCommand('');
    setSArgs('');
    setSEnv('');
    setAdding(false);
  };
  const add = () => {
    const trimmedName = sName.trim();
    const trimmedCommand = sCommand.trim();
    if (!trimmedName || !trimmedCommand) return Alert.alert('Faltan datos', 'El nombre y el comando son obligatorios.');
    if (servers.some((s) => s.name === trimmedName)) return Alert.alert('Ya existe', `Ya hay un servidor llamado «${trimmedName}».`);
    const server: McpServer = { name: trimmedName, command: trimmedCommand, args: sArgs.trim() ? sArgs.trim().split(/\s+/) : [], env: parseEnvLines(sEnv) };
    void save([...servers, server]).then(resetForm);
  };

  return (
    <Screen>
      <BackHeader title="Servidores MCP" subtitle={name || 'Proyecto'} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <T size={12} tone="muted">
          Un servidor MCP es una herramienta extra que el agente puede usar, por ejemplo para leer una base de datos o un
          servicio externo. Esto queda guardado en «.mcp.json» del proyecto; hoy lo lee Claude Code, los demás agentes
          pueden no usarlo todavía.
        </T>
        {loaded && servers.length === 0 ? <T tone="muted">Este proyecto todavía no tiene servidores MCP.</T> : null}
        {servers.length ? (
          <Group>
            {servers.map((s, i) => (
              <Item
                key={s.name}
                first={i === 0}
                icon="chip"
                title={s.name}
                subtitle={`${s.command}${s.args.length ? ` ${s.args.join(' ')}` : ''}`}
                onLongPress={() => remove(s)}
                onPress={() => remove(s)}
              />
            ))}
          </Group>
        ) : null}
        <T size={11} tone="muted">Toca un servidor para quitarlo.</T>

        {adding ? (
          <Group>
            <Item first icon="chip" title="Nuevo servidor">
              <View style={{ gap: 10, marginTop: 10 }}>
                <TextField value={sName} onChange={setSName} label="Nombre" placeholder="por ejemplo: buscador" />
                <TextField value={sCommand} onChange={setSCommand} label="Comando" placeholder="por ejemplo: npx" />
                <TextField value={sArgs} onChange={setSArgs} label="Argumentos (separados por espacio, opcional)" placeholder="-y @algun/paquete-mcp" />
                <TextField value={sEnv} onChange={setSEnv} label="Variables de entorno (una por línea CLAVE=valor, opcional)" placeholder={'CLAVE=valor'} multiline />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pill small primary label="Guardar" onPress={add} />
                  <Pill small label="Cancelar" onPress={resetForm} />
                </View>
              </View>
            </Item>
          </Group>
        ) : (
          <Pill label="+ Agregar servidor" onPress={() => setAdding(true)} />
        )}
      </ScrollView>
    </Screen>
  );
}
