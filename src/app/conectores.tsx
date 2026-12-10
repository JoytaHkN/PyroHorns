import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { ScrollView } from 'react-native';
import { Alert } from '@/components/dialog';
import { Tile3D } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MCP_SERVERS, mcpAddCommand } from '@/data/connectors';
import { openFiles } from '@/lib/files-app';

const terminal = (command: string) => {
  terminalQueue('debian#conectores', `${command}\r`);
  router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'conectores' } });
};

/** Lo que PyroHorns puede conectar: lo propio del teléfono y los conectores de Claude Code en el Taller. */
export default function Conectores() {
  const own = [
    { emoji: '📅', title: 'Calendario', what: 'Los calendarios de tu teléfono', open: () => router.push('/calendario') },
    { emoji: '☁️', title: 'Drive, OneDrive y Dropbox', what: 'Traer carpetas como cuaderno', open: () => router.push('/nubes') },
    { emoji: '🏦', title: 'Correos del banco', what: 'Comparte el aviso con PyroHorns', open: () => router.push('/finanzas') },
    { emoji: '📁', title: 'Archivos del teléfono', what: 'Para adjuntar y ordenar', open: () => openFiles() },
    { emoji: '🐙', title: 'GitHub', what: 'Clonar, subir, incidencias y compilaciones', open: () => router.push('/taller') },
    { emoji: '📺', title: 'Tele', what: 'DLNA y Chromecast', open: () => router.push('/transmitir') },
  ];
  const add = (c: (typeof MCP_SERVERS)[number]) =>
    Alert.alert(`Conectar ${c.label}`, 'Se añade a Claude Code. Después, dentro de Claude, escribe /mcp para iniciar sesión.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Añadir', onPress: () => terminal(mcpAddCommand(c.id, c.url)) },
    ]);

  return (
    <Screen>
      <BackHeader title="Conectores" subtitle="Tus servicios, al alcance de los modelos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <SectionLabel>En el teléfono</SectionLabel>
        <Group>
          {own.map((c, i) => (
            <Item key={c.title} first={i === 0} icon="globe" tile={<Tile3D emoji={c.emoji} size={36} />} title={c.title} subtitle={c.what} onPress={c.open} />
          ))}
        </Group>
        <SectionLabel>De tu cuenta de Claude</SectionLabel>
        <T size={12} tone="muted">Si en el Taller entras en Claude Code con tu cuenta, los conectores que activaste en claude.ai (Gmail, Drive, Calendar, Slack…) aparecen solos.</T>
        <Group>
          <Item first icon="term" title="Ver mis conectores" subtitle="Ejecuta «claude mcp list»" onPress={() => terminal('claude mcp list')} />
        </Group>
        <SectionLabel>Añadir al Taller</SectionLabel>
        <Group>
          {MCP_SERVERS.map((c, i) => (
            <Item key={c.id} first={i === 0} icon="plus" tile={<Tile3D emoji={c.emoji} size={36} />} title={c.label} subtitle={c.url.replace('https://', '')} onPress={() => add(c)} />
          ))}
        </Group>
        <T size={11} tone="muted">Lo que un conector lee pasa por la nube del modelo (Claude), no se queda en el teléfono.</T>
      </ScrollView>
    </Screen>
  );
}
