import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { ACCESS, EFFORTS, MODELS, claudeCommand, sessionName } from '@/lib/workshop';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';

interface Project {
  name: string;
  /** Ruta dentro de Debian. */
  path: string;
}

/** Carpetas con git: las de la carpeta de trabajo de Linux y las de tus proyectos del teléfono. */
function findProjects(workspace: string, share: boolean): Project[] {
  const out: Project[] = [];
  const scan = (uri: string, inside: string, depth: number) => {
    let entries: (Directory | File)[] = [];
    try {
      entries = new Directory(uri).list();
    } catch {
      return;
    }
    for (const e of entries) {
      if (!(e instanceof Directory) || e.name.startsWith('.') || out.length >= 80) continue;
      if (new Directory(e, '.git').exists) out.push({ name: e.name, path: `${inside}/${e.name}` });
      else if (depth > 0) scan(e.uri, `${inside}/${e.name}`, depth - 1);
    }
  };
  if (share) scan(`file://${SHARED_MODELS_DIR.slice(0, SHARED_MODELS_DIR.lastIndexOf('/'))}`, '/sdcard/IA/Proyectos', 1);
  if (workspace) scan(`file://${workspace}`, '/workspace', 1);
  return out;
}

function Chips<V extends string>({ values, value, onPick }: { values: { id: V; label: string }[]; value: V; onPick: (v: V) => void }) {
  const pal = usePalette();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {values.map((v) => (
        <Pressable
          key={v.id}
          onPress={() => onPick(v.id)}
          accessibilityRole="radio"
          accessibilityState={{ checked: v.id === value }}
          style={{ borderRadius: 999, borderWidth: 1, borderColor: v.id === value ? pal.ink : pal.line, backgroundColor: v.id === value ? pal.surface2 : 'transparent', paddingHorizontal: 12, paddingVertical: 6 }}
        >
          <T size={13} weight={v.id === value ? 'semibold' : 'regular'}>{v.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Apartado para programar, separado del chat general. El agente es Claude Code, en el Debian de la app. */
export default function Taller() {
  const options = useSettings((s) => s.workshop);
  const set = useSettings((s) => s.setWorkshop);
  const state = useMemo(() => linuxState('debian'), []);
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [projects] = useState(() => findProjects(state.workspace, share));
  const claude = state.installed && new File(`file://${state.workspace}/../debian/usr/bin/claude`).exists;

  const open = (project: Project) => {
    const name = sessionName(project.path);
    // Solo se escribe al crear la sesión: si ya está abierta, se vuelve a ella tal como quedó.
    terminalQueue(`debian#${name}`, `${claudeCommand(project.path, options)}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: name } });
  };

  return (
    <Screen>
      <BackHeader title="Taller" subtitle="Programar con Claude Code" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
        {!claude ? (
          <Group>
            <Item
              first
              icon="down"
              title="Falta preparar Claude Code"
              subtitle="Termux → Debian: instala Debian y toca «Claude Code»"
              onPress={() => router.push('/terminal/termux')}
            />
          </Group>
        ) : null}
        <SectionLabel>Acceso</SectionLabel>
        <Chips values={ACCESS} value={options.access} onPick={(access) => set({ access })} />
        <SectionLabel>Modelo</SectionLabel>
        <Chips values={[{ id: '', label: 'El de Claude Code' }, ...MODELS.map((m) => ({ id: m, label: m }))]} value={options.model ?? ''} onPick={(m) => set({ model: m || undefined })} />
        <SectionLabel>Pensamiento</SectionLabel>
        <Chips values={[{ id: '', label: 'Normal' }, ...EFFORTS.map((e) => ({ id: e, label: e }))]} value={options.effort ?? ''} onPick={(e) => set({ effort: e || undefined })} />
        <T size={12} tone="muted">Valen al abrir una sesión nueva (o tras «Reiniciar»).</T>
        <SectionLabel>Proyectos</SectionLabel>
        <Group>
          {projects.length ? (
            projects.map((p, i) => <Item key={p.path} first={i === 0} icon="folder" title={p.name} subtitle={p.path} onPress={claude ? () => open(p) : undefined} />)
          ) : (
            <Item first icon="folder" title="Sin proyectos" subtitle={share ? 'Importa tus repos en Debian («Mis repos») o clona uno' : 'Activa «Todo el almacenamiento» en Modelos para ver los del teléfono'} />
          )}
        </Group>
      </ScrollView>
    </Screen>
  );
}
