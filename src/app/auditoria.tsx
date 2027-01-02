import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { AUDIT_TOOLS, auditScript, validHost, type AuditTool } from '@/data/audit-tools';
import { findProjects } from '@/lib/find-projects';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { router } from 'expo-router';
import { uid, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';
import { dayTitle } from '@/lib/note-tools';

/** Auditoría: herramientas de revisión de seguridad y de estructura para usar sobre cualquier proyecto del Taller. */
export default function Auditoria() {
  const pal = usePalette();
  const params = useLocalSearchParams<{ path?: string }>();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const folders = useSettings((s) => s.workshopFolders);
  const state = useMemo(() => linuxState('debian'), []);
  const projects = useMemo(() => {
    const found = findProjects(state.workspace, share);
    const extra = folders.filter((f) => !found.some((p) => p.path === f)).map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1), path }));
    return [...extra, ...found];
  }, [state.workspace, share, folders]);
  const [path, setPath] = useState<string | null>(params.path ?? null);
  const [busy, setBusy] = useState<AuditTool | null>(null);
  const [host, setHost] = useState('127.0.0.1');
  const [output, setOutput] = useState<{ tool: string; code: number; text: string } | null>(null);

  /** ¿Se puede ejecutar ahora? Cada herramienta pide lo suyo: un proyecto, nada, o la dirección de un equipo. */
  const ready = (tool: AuditTool) => (tool.target === 'proyecto' ? !!path : tool.target === 'red' ? validHost(host) : true);
  const targetOf = (tool: AuditTool) => (tool.target === 'proyecto' ? path! : tool.target === 'red' ? host.trim() : '/');
  const saveNote = () => {
    if (!output) return;
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `Auditoría ${output.tool} · ${dayTitle(new Date())}`, text: `${output.text}\n\n#auditoria`, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardado', 'El informe está en Notas, con la etiqueta #auditoria.');
  };

  const run = async (tool: AuditTool) => {
    if (!ready(tool) || busy) return;
    setBusy(tool);
    setOutput(null);
    try {
      const { code, output: text } = await runJob(auditScript(tool.id, targetOf(tool)), share, `Revisando con ${tool.label}…`);
      setOutput({ tool: tool.label, code, text: text.trim() || '(sin salida)' });
    } catch (e) {
      Alert.alert('No se pudo revisar', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen keyboard>
      <BackHeader title="Auditoría" subtitle="Revisar la seguridad y la estructura de un proyecto" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 8 }}>
        {!state.installed ? (
          <Glass raised style={{ borderRadius: 22, padding: 16, gap: 10 }}>
            <T weight="semibold">Primero prepara Linux (Debian)</T>
            <T size={13} tone="muted">La auditoría corre sus herramientas dentro de Debian. Se instala una sola vez desde la Terminal; después vuelve aquí.</T>
            <View style={{ flexDirection: 'row' }}><Pill small primary label="Abrir la Terminal" onPress={() => router.push('/terminal')} /></View>
          </Glass>
        ) : (
          <>
            <Group>
              <Item first icon="lock" title="Privacidad de las apps del teléfono" subtitle="Qué permisos tiene cada app y cuáles son más delicadas" onPress={() => router.push('/privacidad')} />
              <Item icon="chip" title="Revisar un archivo APK" subtitle="Permisos, componentes expuestos y opciones peligrosas, sin instalarlo" onPress={() => router.push({ pathname: '/privacidad', params: { tab: 'apk' } })} />
            </Group>
            <SectionLabel>1 · Proyecto (para las herramientas de código)</SectionLabel>
            <Group>
              {projects.length ? (
                projects.slice(0, 40).map((p, i) => (
                  <Item
                    key={p.path}
                    first={i === 0}
                    icon="folder"
                    title={p.name}
                    subtitle={p.path}
                    end={path === p.path ? <T size={16}>✓</T> : undefined}
                    onPress={() => setPath(p.path)}
                  />
                ))
              ) : (
                <Item first icon="folder" title="Sin proyectos" subtitle="Añade uno en el Taller" />
              )}
            </Group>
            <SectionLabel>2 · Herramienta</SectionLabel>
            {AUDIT_TOOLS.map((tool) => (
              <Glass key={tool.id} style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                <T weight="semibold">{tool.label}</T>
                <T size={13}>{tool.what}</T>
                <T size={11} tone="muted">{`Licencia: ${tool.license}. Red: ${tool.network}`}</T>
                {tool.target === 'red' ? (
                  <TextInput
                    value={host}
                    onChangeText={setHost}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Equipo a revisar (IP o nombre)"
                    placeholderTextColor={pal.muted}
                    accessibilityLabel="Equipo a revisar"
                    style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: pal.text }}
                  />
                ) : null}
                <Pressable
                  onPress={() => void run(tool)}
                  disabled={!ready(tool) || !!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Revisar con ${tool.label}`}
                  style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: ready(tool) && !busy ? pal.ink : pal.surface2 }}
                >
                  <T size={13} weight="semibold" style={ready(tool) && !busy ? { color: pal.bg } : undefined}>
                    {busy?.id === tool.id ? 'Revisando…' : ready(tool) ? 'Instalar y revisar' : tool.target === 'red' ? 'Escribe un equipo válido' : 'Elige un proyecto'}
                  </T>
                </Pressable>
              </Glass>
            ))}
            <T size={11} tone="muted">La primera vez se descarga la herramienta (versión fija, con su huella comprobada). Ninguna viaja dentro de la app.</T>
            {busy ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color={pal.ink} />
                <T size={13}>{`Revisando con ${busy.label}… puede tardar unos minutos`}</T>
              </View>
            ) : null}
            {output ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                <T weight="semibold">{`${output.tool} · ${output.code === 0 ? 'terminó' : `terminó con aviso (código ${output.code})`}`}</T>
                <T size={11} weight="mono" selectable>{output.text}</T>
                <Pressable onPress={saveNote} accessibilityRole="button">
                  <T size={13} weight="semibold">Guardar como nota</T>
                </Pressable>
              </Glass>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
