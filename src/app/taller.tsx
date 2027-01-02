import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState, terminalQueue } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Icon } from '@/components/icons';
import { haceCuanto } from '@/lib/seguir';
import { Chip, GlassInput, Pill } from '@/components/premium';
import { AgentOptions } from '@/components/agent-options';
import { MetodoOpciones } from '@/components/metodo-proyecto';
import { Sheet } from '@/components/sheet';
import { Collapsible, Group, Item, ProgressBar, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { findProjects, type Project } from '@/lib/find-projects';
import { runJob } from '@/lib/linux-job';
import { clonarProyectoPc, nuevoProyectoPc, proyectosPc, tallerEnPc, tallerPcListo } from '@/lib/taller-pc';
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
import { TiraDeslizable } from '@/components/tira-deslizable';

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
  const pc = useMemo(() => tallerEnPc(), []);
  const state = useMemo(() => (pc ? { installed: tallerPcListo(), workspace: '' } : linuxState('debian')), [pc]);
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const find = useCallback(() => (pc ? proyectosPc() : findProjects(state.workspace, share)), [pc, state.workspace, share]);
  const [found, setFound] = useState(find);
  const [panel, setPanel] = useState<'clone' | 'new' | 'options' | 'metodo' | null>(null);
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState('');
  const [repos, setRepos] = useState<{ nameWithOwner: string; isPrivate: boolean }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<JobStep | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const andcode = !pc && share && new File(`file://${encodeURI(ANDCODE_SCRIPT)}`).exists;

  const chosen = folders.filter((p) => !found.some((f) => f.path === p)).map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1), path }));
  const rank = (path: string) => {
    const i = recent.indexOf(path);
    return i < 0 ? recent.length : i;
  };
  // P057: lo que está en la papelera no se muestra (ni sus conversaciones, que solo se ven desde el proyecto).
  const papelera = usePapeleraTaller((s) => s.lista);
  const [verPapelera, setVerPapelera] = useState(false);
  const [todos, setTodos] = useState(false);
  const [verRecientes, setVerRecientes] = useState(true);
  const convs = useConvs((c) => c.list);
  const all = [...chosen, ...found].filter((p) => !papelera.some((e) => e.path === p.path)).sort((a, b) => rank(a.path) - rank(b.path));
  const seguir = all[0] ?? null;
  const ultima = useMemo(() => (seguir ? convs.filter((c) => c.path === seguir.path && !c.archived).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null : null), [convs, seguir]);
  /** Las últimas conversaciones de todos los proyectos (sin archivar): así el espacio de abajo sirve para retomar, no queda vacío. */
  const recientes = useMemo(() => convs.filter((c) => !c.archived && all.some((p) => p.path === c.path)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5), [convs, all]);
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

  /** En el computador no hay Debian: la acción la hace el núcleo (git por proceso) y se refresca la lista. */
  const jobPc = async (title: string, accion: () => Promise<unknown>, ok: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(title);
    setStep(null);
    setMessage(null);
    setFailed(false);
    try {
      await accion();
      setMessage(ok);
      setFound(find());
      return true;
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : errorSummary(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const clone = (what: string) => {
    const source = cloneSource(what);
    if (!source) return warn('Escribe «dueño/nombre» o la dirección https del repositorio.');
    if (pc) return void jobPc(`Clonando ${source.name}…`, () => clonarProyectoPc(source.url, source.name), `Clonado: ${source.name}`);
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
    if (pc) return void jobPc(`Creando ${name}…`, () => nuevoProyectoPc(name), `Creado: ${name}`).then((ok) => ok && setInput(''));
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
  const agent = options.agent ?? (pc ? 'opencode' : 'claude');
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
              title={pc ? 'Falta instalar un agente' : `Falta preparar ${agentName}`}
              subtitle={pc ? 'OpenCode, Claude Code o Codex: instálalos en Ajustes del escritorio' : 'Instala Debian en Explorar → Terminal, y entra a tus cuentas en Perfil → Inicio de sesión'}
              onPress={() => (pc ? router.push('/agentes-pc') : router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian' } }))}
            />
          </Group>
        ) : null}
        {/* P097: «Seguir en»: el proyecto más reciente con su última conversación; el resto, más abajo. */}
        {ready && seguir ? (
          <Pressable onPress={() => open(seguir)} accessibilityRole="button" accessibilityLabel={`Seguir en ${seguir.name}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <Glass raised style={{ borderRadius: 26, padding: 18, gap: 6 }}>
              <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>SEGUIR EN</T>
              <T size={20} weight="bold" numberOfLines={2} maxScale={1.3}>{`📁 ${seguir.name}`}</T>
              <T size={13} tone="muted" numberOfLines={2} maxScale={1.3}>{ultima ? `Última conversación: «${ultima.title}»` : 'Aún sin conversaciones'}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                <Chip soft label={`${agentName} · ${ACCESS.find((a) => a.id === options.access)!.label}`} />
                {ultima ? <T size={12} tone="muted">{haceCuanto(ultima.updatedAt, Date.now())}</T> : null}
                <View style={{ flex: 1 }} />
                <Pill small primary label="Abrir ➤" onPress={() => open(seguir)} />
              </View>
            </Glass>
          </Pressable>
        ) : null}
        {ready && recientes.length ? (
          <Collapsible title={`💬 Conversaciones recientes (${recientes.length})`} detail="Toca una para abrir su proyecto" open={verRecientes} onToggle={() => setVerRecientes((v) => !v)}>
            <Group>
              {recientes.map((c, i) => (
                <Item
                  key={c.id}
                  first={i === 0}
                  icon="chat"
                  title={c.title}
                  subtitle={`${all.find((p) => p.path === c.path)?.name ?? ''} · ${haceCuanto(c.updatedAt, Date.now())}`}
                  onPress={() => { const p = all.find((x) => x.path === c.path); if (p) open(p); }}
                />
              ))}
            </Group>
          </Collapsible>
        ) : null}
        <Collapsible
          title="⚙ Agente, acceso y método"
          detail={`${agentName} · ${agent === 'cloud' ? cloudProvider?.name ?? 'elige proveedor' : ACCESS.find((a) => a.id === options.access)!.label}${agent === 'local' ? ` · ${options.localWhere === 'pc' ? 'Mi PC' : 'Teléfono'}` : ''}${agent === 'claude' && options.model ? ` · ${options.model}` : ''} · Método: ${PARADAS_OPCIONES.find((p) => p.id === metodo.paradas)?.label}`}
          open={panel === 'options'}
          onToggle={() => setPanel(panel === 'options' ? null : 'options')}
        >
          <AgentOptions change={set} />
          <T size={12} tone="muted">También se cambia dentro del chat. La primera vez inicia sesión en Perfil → Inicio de sesión.</T>
          <T weight="semibold" size={14}>📐 Método de proyecto</T>
          <T size={12} tone="muted">{`Para crear algo nuevo por fases (Idea → Aclarar → Plan → Tareas → Hacer). Ahora: ${CUANDO_OPCIONES.find((c) => c.id === metodo.cuando)?.label}. Dentro de cada proyecto: ☰ Herramientas → Método de proyecto.`}</T>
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
              {pc ? null : <Item icon="search" title="Ver mis repositorios" onPress={() => void listRepos()} />}
              {pc ? null : <Item icon="chat" title="Conectar GitHub" subtitle="Una vez: copia el código que salga y confírmalo en la página" onPress={login} />}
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

        {/* P097: los demás proyectos en una tira (tocar abre, mantener pulsado da opciones) y «＋ Nuevo»; la lista completa, plegada. */}
        {ready ? (
          <>
            <SectionLabel>{all.length > 1 ? 'Otros proyectos' : 'Proyectos'}</SectionLabel>
            <TiraDeslizable titulo="Abrir otro proyecto">
              {all.slice(1).map((p) => (
                <Chip key={p.path} label={`📁 ${p.name}`} onPress={() => open(p)} onLongPress={() => menu(p)} />
              ))}
              <Chip label="＋ Nuevo" onPress={() => setAdding(true)} />
            </TiraDeslizable>
          </>
        ) : null}
        <Collapsible title={`Todos los proyectos (${all.length})`} detail="Buscar, abrir y opciones de cada uno" open={todos} onToggle={() => setTodos((v) => !v)}>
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
        </Collapsible>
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
          {pc ? null : <Pill icon="term" label="Terminal" onPress={() => router.push('/terminal/debian')} />}
        </View>
      ) : null}
      <Sheet open={adding} onClose={closeAdding}>
        <Group>
          <Item first icon="down" title="Clonar desde GitHub" subtitle="Uno tuyo o cualquier dirección" onPress={() => toggle('clone')} />
          <Item icon="plus" title="Nuevo proyecto" subtitle="Carpeta vacía con git" onPress={() => toggle('new')} />
          {pc ? null : <Item icon="box" title="Importar carpeta" subtitle="Copia una del teléfono al espacio de Linux" onPress={share ? add(() => void importFolder()) : undefined} />}
          {pc ? null : <Item icon="folder" title="Elegir carpeta existente" subtitle="Se trabaja en ella sin copiarla" onPress={share ? add(() => void addExisting()) : undefined} />}
          {andcode ? (
            <Item icon="down" title="Traer mis repos de and-code" subtitle="Los que ya tienes no se tocan" onPress={add(() => void job('Trayendo tus repos…', andcodeScript(), 'Repos de and-code listos.'))} />
          ) : null}
        </Group>
      </Sheet>
    </Screen>
  );
}
