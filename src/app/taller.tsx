import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import { Icon } from '@/components/icons';
import { Chip, GlassInput, Pill } from '@/components/premium';
import { AgentOptions } from '@/components/agent-options';
import { MetodoOpciones } from '@/components/metodo-proyecto';
import { Sheet } from '@/components/sheet';
import { Collapsible, Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { findProjects, type Project } from '@/lib/find-projects';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import {
  ANDCODE_SCRIPT,
  GITHUB_DEVICE_URL,
  GH_ACTIONS,
  ghScript,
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
import { AGENTS_CLI } from '@/data/agent-clis';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { ACCESS } from '@/lib/workshop';
import { CUANDO_OPCIONES, PARADAS_OPCIONES } from '@/lib/metodo-proyecto';
import { useMetodo } from '@/store/metodo-proyecto';
import { borrarScript, diasRestantes, eliminable, vencidos } from '@/lib/papelera-taller';
import { usePapeleraTaller } from '@/store/papelera-taller';
import { tableroDeProyecto } from '@/lib/proyectos';
import { useProyectos } from '@/store/proyectos';
import { uid } from '@/store/chat';
import { useConvs } from '@/store/taller-conversaciones';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

/** Apartado para programar, separado del chat general: Claude Code, Codex u OpenCode en el Debian de la app. */
export default function Taller() {
  const pal = usePalette();
  const options = useSettings((s) => s.workshop);
  const metodo = useMetodo((s) => s.config);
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
  const [panel, setPanel] = useState<'clone' | 'new' | 'options' | 'metodo' | null>(null);
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState('');
  const [repos, setRepos] = useState<{ nameWithOwner: string; isPrivate: boolean }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<JobStep | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const andcode = share && new File(`file://${encodeURI(ANDCODE_SCRIPT)}`).exists;

  const chosen = folders.filter((p) => !found.some((f) => f.path === p)).map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1), path }));
  const rank = (path: string) => {
    const i = recent.indexOf(path);
    return i < 0 ? recent.length : i;
  };
  // P057: lo que está en la papelera no se muestra (ni sus conversaciones, que solo se ven desde el proyecto).
  const papelera = usePapeleraTaller((s) => s.lista);
  const [verPapelera, setVerPapelera] = useState(false);
  const all = [...chosen, ...found].filter((p) => !papelera.some((e) => e.path === p.path)).sort((a, b) => rank(a.path) - rank(b.path));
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
  const visibleRepos = repos.filter((r) => r.nameWithOwner.toLowerCase().includes(input.trim().toLowerCase())).slice(0, 60);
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
  /** P057: borra de verdad (tras los 7 días o con «Borrar ahora») y se lleva sus conversaciones; el consumo se conserva. */
  const borrarDefinitivo = useCallback(
    async (path: string, silencioso: boolean) => {
      const { code, output } = await runJob(borrarScript(path), share, 'Vaciando la papelera del Taller…').catch(() => ({ code: 1, output: '' }));
      if (code !== 0) {
        if (!silencioso) Alert.alert('No se pudo borrar', output.split('\n').slice(-3).join('\n'));
        return;
      }
      const convs = useConvs.getState();
      for (const c of convs.list.filter((x) => x.path === path)) convs.remove(c.id);
      usePapeleraTaller.getState().olvidar(path);
      setFound(find());
    },
    [share, find],
  );
  // Al abrir el Taller, lo que cumplió 7 días en la papelera se borra (sin preguntar: ya se decidió al eliminarlo).
  useEffect(() => {
    if (!state.installed) return;
    for (const e of vencidos(usePapeleraTaller.getState().lista, Date.now())) void borrarDefinitivo(e.path, true);
  }, [state.installed, borrarDefinitivo]);
  /** P058 B: el tablero de tareas, fallos e ideas del proyecto (se crea la primera vez). */
  const tablero = (p: Project) => {
    const st = useProyectos.getState();
    let id = tableroDeProyecto(st.boards, p.path)?.id;
    if (!id) {
      id = uid();
      st.createBoard(id, p.name, p.path);
    }
    router.push({ pathname: '/proyectos', params: { tablero: id } });
  };
  /** P058 C: publicar en la web con GitHub Pages. */
  const publicar = (p: Project) => router.push({ pathname: '/taller-publicar', params: { path: p.path, name: p.name } });
  const eliminar = (p: Project, modo: 'telefono' | 'github') => router.push({ pathname: '/taller-eliminar', params: { path: p.path, name: p.name, modo } });
  const menu = (p: Project) =>
    Alert.alert(p.name, 'Subir guarda todos los cambios y los envía a GitHub; si el proyecto no está allí, crea un repositorio privado.', [
      ...(folders.includes(p.path) ? [{ text: 'Quitar de la lista', onPress: () => useSettings.getState().setWorkshopFolder(p.path, false) }] : []),
      ...(eliminable(p.path)
        ? [
            { text: '🗑 Eliminar del teléfono…', style: 'destructive' as const, onPress: () => eliminar(p, 'telefono') },
            { text: '⚠ Eliminar también en GitHub…', style: 'destructive' as const, onPress: () => eliminar(p, 'github') },
          ]
        : []),
      { text: 'Cancelar', style: 'cancel' as const },
      { text: 'Subir a GitHub', onPress: () => void job(`Subiendo ${p.name}…`, publishScript(p.path, p.name), `Subido: ${p.name}`) },
      { text: '🌐 Publicar en la web…', onPress: () => publicar(p) },
      { text: '📋 Tablero del proyecto', onPress: () => tablero(p) },
      { text: '🧪 Probadores con IA', onPress: () => router.push({ pathname: '/probadores', params: { path: p.path, name: p.name } }) },
      ...GH_ACTIONS.map((a) => ({
        text: a.label,
        onPress: () => {
          terminalQueue('debian#github', `${ghScript(p.path, a.command)}\r`);
          router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'github' } });
        },
      })),
    ]);

  // Todo se trabaja desde el chat del proyecto (los cuatro agentes); la terminal queda como extra dentro de él.
  const agent = options.agent ?? 'claude';
  const agentName = agent === 'cloud' ? '☁️ Nube (API)' : agent === 'local' ? '🧠 Agente local' : AGENTS_CLI.find((a) => a.id === agent)?.label ?? 'Claude Code';
  const cloudProvider = CLOUD_COMPANIES.find((c) => c.id === (options.cloudProvider ?? ''));
  const open = (project: Project) => {
    useSettings.getState().openedProject(project.path);
    router.push({ pathname: '/taller-chat', params: { path: project.path, name: project.name } });
  };
  /** Lo básico es tener Debian; cada agente avisa dentro del chat si le falta instalarse o entrar. */
  const ready = state.installed;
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
      <BackHeader title="Taller" />
      <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingBottom: 8 }} style={{ flexGrow: 0, flexShrink: 0 }}>
        <Chip soft label={agentName} />
        {agent === 'local' ? <Chip soft label={options.localWhere === 'pc' ? 'Mi PC' : 'Teléfono'} /> : null}
        {agent !== 'cloud' ? (
          <Chip soft label={ACCESS.find((a) => a.id === options.access)!.label} />
        ) : cloudProvider ? (
          <Chip soft label={cloudProvider.name} />
        ) : null}
      </ScrollView>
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
              subtitle="Instala Debian en Explorar → Terminal, y entra a tus cuentas en Perfil → Inicio de sesión"
              onPress={() => router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian' } })}
            />
          </Group>
        ) : null}
        <Collapsible
          title="Agente, acceso y modelo"
          detail={agent === 'local' ? `${agentName} · ${options.localWhere === 'pc' ? 'Mi PC' : 'Teléfono'} · ${ACCESS.find((a) => a.id === options.access)!.label}` : agent === 'cloud' ? `${agentName} · ${cloudProvider?.name ?? 'elige proveedor'}${options.model ? ` · ${cloudProvider?.models.find((m) => m.apiModel === options.model)?.name ?? options.model}` : ''}` : `${agentName} · ${ACCESS.find((a) => a.id === options.access)!.label}${agent === 'claude' && options.model ? ` · ${options.model}` : ''}`}
          open={panel === 'options'}
          onToggle={() => setPanel(panel === 'options' ? null : 'options')}
        >
          <AgentOptions change={set} />
          <T size={12} tone="muted">También se cambia dentro del chat. La primera vez inicia sesión en Perfil → Inicio de sesión.</T>
        </Collapsible>
        <Collapsible
          title="📐 Método de proyecto"
          detail={`${CUANDO_OPCIONES.find((c) => c.id === metodo.cuando)?.label} · ${PARADAS_OPCIONES.find((p) => p.id === metodo.paradas)?.label}`}
          open={panel === 'metodo'}
          onToggle={() => setPanel(panel === 'metodo' ? null : 'metodo')}
        >
          <T size={12} tone="muted">Para crear algo nuevo por fases (Idea → Aclarar → Plan → Tareas → Hacer). Dentro de cada proyecto: ☰ Herramientas → Método de proyecto.</T>
          <MetodoOpciones />
        </Collapsible>

        {panel === 'new' ? (
          <>
            <GlassInput value={input} onChangeText={setInput} placeholder="Nombre del proyecto" onSubmitEditing={create} />
            <Group>
              <Item first icon="plus" title="Crear" onPress={create} />
            </Group>
          </>
        ) : null}
        {panel === 'clone' ? (
          <>
            <GlassInput value={input} onChangeText={setInput} placeholder="dueño/nombre, https://… o buscar" autoCapitalize="none" autoCorrect={false} />
            <Group>
              <Item first icon="down" title="Clonar lo escrito" onPress={() => clone(input)} />
              <Item icon="search" title="Ver mis repositorios" onPress={() => void listRepos()} />
              <Item icon="chat" title="Conectar GitHub" subtitle="Una vez: copia el código que salga y confírmalo en la página" onPress={login} />
              <Item icon="note" title="Abrir la página del código" subtitle={GITHUB_DEVICE_URL} onPress={() => void Linking.openURL(GITHUB_DEVICE_URL)} />
            </Group>
            {repos.length ? (
              <Group>
                {visibleRepos.map((r, i) => (
                  <Item key={r.nameWithOwner} first={i === 0} icon="folder" title={r.nameWithOwner} subtitle={r.isPrivate ? 'privado' : 'público'} onPress={() => clone(r.nameWithOwner)} />
                ))}
              </Group>
            ) : null}
          </>
        ) : null}

        <SectionLabel>{`Proyectos (${all.length})`}</SectionLabel>
        {all.length > 8 ? <GlassInput value={filter} onChangeText={setFilter} placeholder="Buscar proyecto" autoCapitalize="none" /> : null}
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
                  <Pressable onPress={() => menu(p)} accessibilityRole="button" accessibilityLabel={`Opciones de ${p.name}`} hitSlop={12}>
                    <Icon name="more" size={20} color={pal.muted} />
                  </Pressable>
                }
              />
            ))
          ) : (
            <Item first icon="folder" title="Sin proyectos" subtitle={state.installed ? 'Toca «Añadir proyecto»' : 'Primero instala Debian (Terminal Debian)'} />
          )}
        </Group>
        {papelera.length ? (
          <Collapsible title={`🗑 Papelera (${papelera.length})`} detail="Se recuperan con sus conversaciones; a los 7 días se borran solos" open={verPapelera} onToggle={() => setVerPapelera((v) => !v)}>
            <Group>
              {papelera.map((e, i) => {
                const dias = diasRestantes(e, Date.now());
                return (
                  <Item key={e.path} first={i === 0} icon="trash" title={e.name} subtitle={dias ? `Se borra en ${dias} ${dias === 1 ? 'día' : 'días'} · ${e.path}` : `Se borra al abrir el Taller · ${e.path}`}>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', paddingTop: 6 }}>
                      <Chip label="Recuperar" onPress={() => { usePapeleraTaller.getState().recuperar(e.path); setFound(find()); }} />
                      <Chip
                        label="Borrar ahora"
                        soft
                        onPress={() =>
                          Alert.alert(`¿Borrar «${e.name}» para siempre?`, 'Se borran la carpeta y sus conversaciones del Taller. No se puede deshacer. GitHub no se toca.', [
                            { text: 'Cancelar', style: 'cancel' },
                            { text: 'Borrar para siempre', style: 'destructive', onPress: () => void borrarDefinitivo(e.path, false) },
                          ])
                        }
                      />
                    </View>
                  </Item>
                );
              })}
            </Group>
          </Collapsible>
        ) : null}
      </ScrollView>
      {state.installed ? (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 6 }}>
          <View style={{ flex: 1 }}>
            <Pill icon="plus" label="Añadir proyecto" primary onPress={() => setAdding(true)} />
          </View>
          <Pill icon="term" label="Terminal" onPress={() => router.push('/terminal/debian')} />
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
