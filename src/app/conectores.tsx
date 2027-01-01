import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { TileGrid } from '@/components/tiles';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item } from '@/components/list';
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

  const [claude, setClaude] = useState(false);
  const [taller, setTaller] = useState(false);

  return (
    <Screen>
      <BackHeader title="Conectores" subtitle="Tus servicios, al alcance de los modelos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {/* P097: manda «En tu teléfono»; lo de Claude y lo que se añade al Taller, en desplegables. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 14, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`EN TU TELÉFONO · ${own.length}`}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {own.map((c) => (
              <Pressable key={c.title} onPress={c.open} accessibilityRole="button" accessibilityLabel={`${c.title}. ${c.what}`} style={{ width: '48.5%', flexGrow: 1 }}>
                <Glass style={{ borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, minHeight: 64, gap: 2 }}>
                  <T size={18}>{c.emoji}</T>
                  <T size={13} weight="bold" maxScale={1.3}>{c.title}</T>
                  <T size={10} tone="muted" numberOfLines={2} maxScale={1.3}>{c.what}</T>
                </Glass>
              </Pressable>
            ))}
          </View>
        </Glass>
        <Collapsible title="De tu cuenta de Claude" detail="Ver mis conectores · claude mcp list" open={claude} onToggle={() => setClaude(!claude)}>
          <View style={{ padding: 12, gap: 8 }}>
            <T size={12} tone="muted">Si en el Taller entras en Claude Code con tu cuenta, los conectores que activaste en claude.ai (Gmail, Drive, Calendar, Slack…) aparecen solos.</T>
            <Group>
              <Item first icon="term" title="Ver mis conectores" subtitle="Ejecuta «claude mcp list»" onPress={() => terminal('claude mcp list')} />
            </Group>
          </View>
        </Collapsible>
        <Collapsible title="Añadir al Taller" detail="Gmail, Drive, Calendar, Slack…" open={taller} onToggle={() => setTaller(!taller)}>
          <View style={{ padding: 12, gap: 8 }}>
            <TileGrid columns={3} items={MCP_SERVERS.map((c) => ({ key: c.id, emoji: c.emoji, label: c.label, onPress: () => add(c) }))} />
            <T size={11} tone="muted">Lo que un conector lee pasa por la nube del modelo (Claude), no se queda en el teléfono.</T>
          </View>
        </Collapsible>
      </ScrollView>
    </Screen>
  );
}
