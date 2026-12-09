import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { AUDIT_TOOLS, auditScript, type AuditTool } from '@/data/audit-tools';
import { findProjects } from '@/lib/find-projects';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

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
  const [output, setOutput] = useState<{ tool: string; code: number; text: string } | null>(null);

  const run = async (tool: AuditTool) => {
    if (!path || busy) return;
    setBusy(tool);
    setOutput(null);
    try {
      const { code, output: text } = await runJob(auditScript(tool.id, path), share, `Revisando con ${tool.label}…`);
      setOutput({ tool: tool.label, code, text: text.trim() || '(sin salida)' });
    } catch (e) {
      Alert.alert('No se pudo revisar', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Auditoría" subtitle="Revisar la seguridad y la estructura de un proyecto" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
        {!state.installed ? (
          <T tone="muted">Hace falta Debian: instálalo en Menú → Terminal.</T>
        ) : (
          <>
            <SectionLabel>1 · Proyecto</SectionLabel>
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
                <Pressable
                  onPress={() => void run(tool)}
                  disabled={!path || !!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Revisar con ${tool.label}`}
                  style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: path && !busy ? pal.ink : pal.surface2 }}
                >
                  <T size={13} weight="semibold" style={path && !busy ? { color: pal.bg } : undefined}>
                    {busy?.id === tool.id ? 'Revisando…' : path ? 'Instalar y revisar' : 'Elige un proyecto'}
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
              </Glass>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
