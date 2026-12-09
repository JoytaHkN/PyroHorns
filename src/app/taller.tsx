import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { BarButton } from '@/components/bottom-bar';
import { Sheet } from '@/components/sheet';
import { Collapsible, Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import {
  ANDCODE_SCRIPT,
  GITHUB_DEVICE_URL,
  GITHUB_LOGIN,
  andcodeScript,
  cloneScript,
  cloneSource,
  folderName,
  importScript,
  jobStep,
  type JobStep,
  listReposScript,
  newProjectScript,
  parseRepos,
  phonePath,
  publishScript,
} from '@/lib/projects';
import { AGENTS_CLI, cliCommand } from '@/data/agent-clis';
import { ACCESS, EFFORTS, MODELS, sessionName } from '@/lib/workshop';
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

/** Apartado para programar, separado del chat general: Claude Code, Codex u OpenCode en el Debian de la app. */
export default function Taller() {
  const pal = usePalette();
  const options = useSettings((s) => s.workshop);
  const set = useSettings((s) => s.setWorkshop);
  const folders = useSettings((s) => s.workshopFolders);
  const recent = useSettings((s) => s.workshopRecent);
  const [adding, setAdding] = useState(false);
  const closeAdding = useCallback(() => setAdding(false), []);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const state = useMemo(() => linuxState('debian'), []);
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const find = useCallback(() => findProjects(state.workspace, share), [state.workspace, share]);
  const [found, setFound] = useState(find);
  const [panel, setPanel] = useState<'clone' | 'new' | 'options' | null>(null);
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState('');
  const [repos, setRepos] = useState<{ nameWithOwner: string; isPrivate: boolean }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<JobStep | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const claude = state.installed && new File(`file://${state.workspace}/../debian/usr/bin/claude`).exists;
  const andcode = share && new File(`file://${encodeURI(ANDCODE_SCRIPT)}`).exists;

  const chosen = folders.filter((p) => !found.some((f) => f.path === p)).map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1), path }));
  const rank = (path: string) => {
    const i = recent.indexOf(path);
    return i < 0 ? recent.length : i;
  };
  const all = [...chosen, ...found].sort((a, b) => rank(a.path) - rank(b.path));
  const projects = all.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));

  const warn = (text: string) => {
    setFailed(true);
    setMessage(text);
  };

  /** Corre una orden en Debian y cuenta cómo fue; devuelve su salida si salió bien. */
  const job = async (title: string, script: string, ok: string): Promise<string | null> => {
    if (busy) return null;
    setBusy(title);
    setStep(null);
    setMessage(null);
    setFailed(false);
    try {
      const { code, output } = await runJob(script, share, title, (line) => {
        const next = jobStep(line);
        if (next) setStep(next);
      });
      setFailed(code !== 0);
      setMessage(code === 0 ? ok || null : `Código ${code}.\n${output.split('\n').slice(-6).join('\n')}`);
      setFound(find());
      return code === 0 ? output : null;
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : errorSummary(e));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const clone = (what: string) => {
    const source = cloneSource(what);
    if (!source) return warn('Escribe «dueño/nombre» o la dirección https del repositorio.');
    void job(`Clonando ${source.name}…`, cloneScript(source.url, source.name), `Clonado: ${source.name}`);
  };
  const listRepos = async () => {
    const output = await job('Leyendo tus repositorios…', listReposScript(), '');
    if (output !== null) setRepos(parseRepos(output));
  };
  const login = () => {
    terminalQueue('debian#github', `${GITHUB_LOGIN}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'github' } });
  };
  const create = () => {
    const name = folderName(input);
    if (!name) return warn('Escribe un nombre para el proyecto.');
    void job(`Creando ${name}…`, newProjectScript(name), `Creado: ${name}`).then((r) => r !== null && setInput(''));
  };
  const pick = async (): Promise<string | null> => {
    let uri: string;
    try {
      uri = (await Directory.pickDirectoryAsync()).uri;
    } catch {
      return null;
    }
    const path = phonePath(uri);
    if (!path) warn('Elige una carpeta de la memoria del teléfono.');
    return path;
  };
  const importFolder = async () => {
    const path = await pick();
    if (!path) return;
    const name = folderName(path.slice(path.lastIndexOf('/') + 1));
    void job(`Copiando ${name}…`, importScript(path, name), `Copiada a Linux: ${name}`);
  };
  const addExisting = async () => {
    const path = await pick();
    if (path) useSettings.getState().setWorkshopFolder(path, true);
  };
  const menu = (p: Project) =>
    Alert.alert(p.name, 'Subir guarda todos los cambios y los envía a GitHub; si el proyecto no está allí, crea un repositorio privado.', [
      ...(folders.includes(p.path) ? [{ text: 'Quitar de la lista', onPress: () => useSettings.getState().setWorkshopFolder(p.path, false) }] : []),
      { text: 'Cancelar', style: 'cancel' as const },
      { text: 'Subir a GitHub', onPress: () => void job(`Subiendo ${p.name}…`, publishScript(p.path, p.name), `Subido: ${p.name}`) },
    ]);

  // Chat propio; desde él se puede pasar a la terminal del mismo proyecto.
  const agent = options.agent ?? 'claude';
  const agentName = AGENTS_CLI.find((a) => a.id === agent)!.label;
  const open = (project: Project) => {
    useSettings.getState().openedProject(project.path);
    if (agent === 'claude') return router.push({ pathname: '/taller-chat', params: { path: project.path, name: project.name } });
    const session = `${agent}-${sessionName(project.path)}`;
    terminalQueue(`debian#${session}`, `${cliCommand(agent, project.path, options.access)}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session } });
  };
  /** Claude Code necesita estar ya instalado; los otros se instalan al abrir el primer proyecto. */
  const ready = agent === 'claude' ? claude : state.installed;
  const field = { borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink };
  // La hoja se cierra y el formulario aparece arriba de la lista.
  const toggle = (next: 'clone' | 'new') => {
    setAdding(false);
    setPanel(next);
    setInput('');
    scroll.current?.scrollTo({ y: 0 });
  };
  const add = (action: () => void) => () => {
    setAdding(false);
    action();
  };

  return (
    <Screen>
      <BackHeader title="Taller" subtitle={`Programar con ${agentName}`} />
      {/* Fuera de la lista: se ve aunque se haya tocado un repositorio muy abajo. */}
      {busy || message ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <Group>
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
              {busy ? <ActivityIndicator size="large" color={pal.ink} /> : <T size={26}>{failed ? '⚠️' : '✅'}</T>}
              <View style={{ flex: 1, gap: 4 }}>
                <T weight="semibold" size={15}>{busy ?? (failed ? 'No se pudo' : 'Listo')}</T>
                {busy ? (
                  <>
                    <T size={12} tone="muted">
                      {step ? `${step.label}${step.value !== undefined ? ` · ${Math.round(step.value * 100)} %` : ''}${step.detail ? ` · ${step.detail}` : ''}` : 'Empezando…'}
                    </T>
                    {step?.value !== undefined ? <ProgressBar value={step.value} /> : null}
                  </>
                ) : (
                  <T size={12} tone="muted">{message}</T>
                )}
              </View>
              {busy ? null : (
                <Pressable onPress={() => setMessage(null)} accessibilityRole="button" accessibilityLabel="Cerrar aviso" hitSlop={12}>
                  <T size={16} tone="muted">✕</T>
                </Pressable>
              )}
            </View>
          </Group>
        </View>
      ) : null}
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 12, gap: 8 }} keyboardShouldPersistTaps="handled">
        {!ready ? (
          <Group>
            <Item
              first
              icon="down"
              title={`Falta preparar ${agentName}`}
              subtitle={agent === 'claude' ? 'Terminal Debian: instálalo y toca «Claude»' : 'Instala Debian en la terminal'}
              onPress={() => router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian' } })}
            />
          </Group>
        ) : null}
        <Collapsible
          title="Agente, acceso y modelo"
          detail={`${agentName} · ${ACCESS.find((a) => a.id === options.access)!.label}${agent === 'claude' && options.model ? ` · ${options.model}` : ''}`}
          open={panel === 'options'}
          onToggle={() => setPanel(panel === 'options' ? null : 'options')}
        >
          <SectionLabel>Agente</SectionLabel>
          <Chips values={AGENTS_CLI} value={agent} onPick={(a) => set({ agent: a })} />
          {agent === 'opencode' || agent === 'agy' ? (
            <T size={12} tone="muted">
              {agent === 'agy'
                ? 'Antigravity se abre en la terminal en modo plan: conversa y planifica, no cambia archivos. La primera vez elige «Google OAuth», abre la dirección que salga y pega el código.'
                : 'OpenCode usa sus propios permisos y modelos: se eligen dentro de él. Se abre en la terminal.'}
            </T>
          ) : (
            <>
          <SectionLabel>Acceso</SectionLabel>
          <Chips values={ACCESS} value={options.access} onPick={(access) => set({ access })} />
              {agent === 'codex' ? <T size={12} tone="muted">Codex se abre en la terminal; el modelo se elige dentro con /model.</T> : null}
            </>
          )}
          {agent === 'claude' ? (
            <>
          <SectionLabel>Modelo</SectionLabel>
          <Chips values={[{ id: '', label: 'El de Claude Code' }, ...MODELS.map((m) => ({ id: m, label: m }))]} value={options.model ?? ''} onPick={(m) => set({ model: m || undefined })} />
          <SectionLabel>Pensamiento</SectionLabel>
          <Chips values={[{ id: '', label: 'Normal' }, ...EFFORTS.map((e) => ({ id: e, label: e }))]} value={options.effort ?? ''} onPick={(e) => set({ effort: e || undefined })} />
          <T size={12} tone="muted">Valen al empezar o al reanudar una conversación. La primera vez inicia sesión en Terminal Debian → «Claude».</T>
            </>
          ) : null}
        </Collapsible>

        {panel === 'new' ? (
          <>
            <TextInput value={input} onChangeText={setInput} placeholder="Nombre del proyecto" placeholderTextColor={pal.muted} style={field} onSubmitEditing={create} />
            <Group>
              <Item first icon="plus" title="Crear" onPress={create} />
            </Group>
          </>
        ) : null}
        {panel === 'clone' ? (
          <>
            <TextInput value={input} onChangeText={setInput} placeholder="dueño/nombre, https://… o buscar" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} style={field} />
            <Group>
              <Item first icon="down" title="Clonar lo escrito" onPress={() => clone(input)} />
              <Item icon="search" title="Ver mis repositorios" onPress={() => void listRepos()} />
              <Item icon="chat" title="Conectar GitHub" subtitle="Una vez: copia el código que salga y confírmalo en la página" onPress={login} />
              <Item icon="note" title="Abrir la página del código" subtitle={GITHUB_DEVICE_URL} onPress={() => void Linking.openURL(GITHUB_DEVICE_URL)} />
            </Group>
            {repos.length ? (
              <Group>
                {repos
                  .filter((r) => r.nameWithOwner.toLowerCase().includes(input.trim().toLowerCase()))
                  .slice(0, 60)
                  .map((r, i) => (
                    <Item key={r.nameWithOwner} first={i === 0} icon="folder" title={r.nameWithOwner} subtitle={r.isPrivate ? 'privado' : 'público'} onPress={() => clone(r.nameWithOwner)} />
                  ))}
              </Group>
            ) : null}
          </>
        ) : null}

        <SectionLabel>{`Proyectos (${all.length})`}</SectionLabel>
        {all.length > 8 ? <TextInput value={filter} onChangeText={setFilter} placeholder="Buscar proyecto" placeholderTextColor={pal.muted} autoCapitalize="none" style={field} /> : null}
        <Group>
          {projects.length ? (
            projects.map((p, i) => (
              <Item
                key={p.path}
                first={i === 0}
                icon="folder"
                title={p.name}
                subtitle={p.path}
                onPress={ready ? () => open(p) : undefined}
                onLongPress={() => menu(p)}
                end={
                  <Pressable onPress={() => menu(p)} accessibilityRole="button" accessibilityLabel={`Opciones de ${p.name}`} hitSlop={10}>
                    <T size={18} tone="muted">⋮</T>
                  </Pressable>
                }
              />
            ))
          ) : (
            <Item first icon="folder" title="Sin proyectos" subtitle={state.installed ? 'Toca «Añadir proyecto»' : 'Primero instala Debian (Terminal Debian)'} />
          )}
        </Group>
      </ScrollView>
      {state.installed ? (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 6 }}>
          <View style={{ flex: 1 }}>
            <BarButton icon="plus" label="Añadir proyecto" onPress={() => setAdding(true)} />
          </View>
          <BarButton icon="term" label="Terminal" onPress={() => router.push('/terminal/debian')} />
        </View>
      ) : null}
      <Sheet open={adding} onClose={closeAdding}>
        <Group>
          <Item first icon="down" title="Clonar desde GitHub" subtitle="Uno tuyo o cualquier dirección" onPress={() => toggle('clone')} />
          <Item icon="plus" title="Nuevo proyecto" subtitle="Carpeta vacía con git" onPress={() => toggle('new')} />
          <Item icon="box" title="Importar carpeta" subtitle="Copia una del teléfono al espacio de Linux" onPress={share ? add(() => void importFolder()) : undefined} />
          <Item icon="folder" title="Elegir carpeta existente" subtitle="Se trabaja en ella sin copiarla" onPress={share ? add(() => void addExisting()) : undefined} />
          {andcode ? (
            <Item icon="down" title="Traer mis repos de and-code" subtitle="Los que ya tienes no se tocan" onPress={add(() => void job('Trayendo tus repos…', andcodeScript(), 'Repos de and-code listos.'))} />
          ) : null}
        </Group>
      </Sheet>
    </Screen>
  );
}
