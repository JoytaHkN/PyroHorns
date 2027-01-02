import { router } from 'expo-router';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View, Pressable } from 'react-native';
import { IconTile, Icon } from '@/components/icons';
import { Card, Collapsible } from '@/components/list';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { Alert } from '@/components/dialog';
import { Chip, EmptyState, GlassInput, Pill } from '@/components/premium';
import { Sheet } from '@/components/sheet';
import { currentAgent } from '@/lib/engine';
import { findProjects } from '@/lib/find-projects';
import { elMasReciente, proyectosDeChat, proyectosDeTaller, type ProyectoVista, type TipoProyecto } from '@/lib/proyectos-vista';
import { haceCuanto } from '@/lib/seguir';
import { useChat } from '@/store/chat';
import { usePapeleraTaller } from '@/store/papelera-taller';
import { useSettings } from '@/store/settings';
import { useConvs } from '@/store/taller-conversaciones';
import { usePalette } from '@/theme/use-palette';

const ANTES = 6;

export default function Projects() {
  const pal = usePalette();
  const projects = useChat((s) => s.projects);
  const conversations = useChat((s) => s.conversations);
  const addProject = useChat((s) => s.addProject);
  const removeProject = useChat((s) => s.removeProject);
  const undo = useUndo();
  const newConversation = useChat((s) => s.newConversation);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const closeSheet = useCallback(() => { setOpen(false); setName(''); }, []);

  // Los del Taller: las mismas carpetas que ve el Taller (con git en Linux y en tus proyectos del teléfono), sin lo de la papelera.
  const folders = useSettings((s) => s.workshopFolders);
  const recent = useSettings((s) => s.workshopRecent);
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const debian = useMemo(() => linuxState('debian'), []);
  const papelera = usePapeleraTaller((s) => s.lista);
  const tallerConvs = useConvs((c) => c.list);
  const found = useMemo(() => findProjects(debian.workspace, share), [debian.workspace, share]);
  const carpetas = useMemo(() => {
    const chosen = folders.filter((p) => !found.some((f) => f.path === p)).map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1), path }));
    return [...chosen, ...found].filter((p) => !papelera.some((e) => e.path === p.path));
  }, [folders, found, papelera]);
  const delChat = useMemo(() => proyectosDeChat(projects, conversations), [projects, conversations]);
  const delTaller = useMemo(() => proyectosDeTaller(carpetas, recent, tallerConvs), [carpetas, recent, tallerConvs]);
  const seguir = useMemo(() => elMasReciente(delChat, delTaller), [delChat, delTaller]);
  const [verTodosTaller, setVerTodosTaller] = useState(false);
  // P121: cada grupo se pliega (con muchas herramientas y proyectos, lo que no usas no estorba).
  const [abiertoChat, setAbiertoChat] = useState(true);
  const [abiertoTaller, setAbiertoTaller] = useState(true);

  const create = () => {
    if (!name.trim()) return;
    addProject(name.trim());
    setName('');
    setOpen(false);
  };

  const openChat = (id: string) => {
    newConversation(currentAgent(), id);
    router.navigate('/chat');
  };
  /** Un proyecto del Taller se abre en su chat con el agente; sin Debian preparado, el Taller explica qué falta. */
  const openTaller = (path: string, nombre: string) => {
    if (!debian.installed) return router.push('/taller');
    useSettings.getState().openedProject(path);
    router.push({ pathname: '/taller-chat', params: { path, name: nombre } });
  };
  const abrir = (p: ProyectoVista) => (p.tipo === 'chat' ? openChat(p.id) : openTaller(p.id, p.nombre));
  const cuantas = (p: ProyectoVista) => (p.conversaciones === 0 ? 'Sin conversaciones · toca para empezar' : `${p.conversaciones} ${p.conversaciones === 1 ? 'conversación' : 'conversaciones'}`);
  const resto = (tipo: TipoProyecto) => (tipo === 'chat' ? delChat : delTaller).filter((p) => p.id !== seguir?.id || p.tipo !== seguir.tipo);
  const restoChat = resto('chat');
  const restoTaller = resto('taller');
  const tallerVisible = verTodosTaller ? restoTaller : restoTaller.slice(0, ANTES);

  const fila = (p: ProyectoVista, borrar?: () => void) => (
    <Card key={`${p.tipo}:${p.id}`} onPress={() => abrir(p)}>
      <IconTile name="folder" size={44} />
      <View style={{ flex: 1, gap: 4 }}>
        <T weight="semibold" size={16} numberOfLines={2} ellipsizeMode="tail">{p.nombre}</T>
        {p.lugar ? <T size={12} weight="semibold" numberOfLines={1}>{`📍 ${p.lugar}`}</T> : null}
        {p.ruta ? <T size={11} tone="muted" numberOfLines={1} ellipsizeMode="middle">{p.ruta}</T> : null}
        <T size={13} tone="muted">{cuantas(p)}{p.ultimaAt ? ` · ${haceCuanto(p.ultimaAt, Date.now())}` : ''}</T>
        {p.ultimaTitulo ? <T size={12} tone="muted" numberOfLines={1}>{`«${p.ultimaTitulo}»`}</T> : null}
      </View>
      {borrar ? (
        <Pressable
          onPress={borrar}
          accessibilityRole="button"
          accessibilityLabel={`Borrar ${p.nombre}`}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' })}
        >
          <Icon name="trash" size={18} color={pal.muted} />
        </Pressable>
      ) : null}
    </Card>
  );

  return (
    <Screen tabs>
      <BackHeader title="Proyectos" subtitle="Del chat y del Taller, cada uno en su sitio" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 24 }}>
        {/* «Seguir en»: el de la conversación más reciente, sea del chat o del Taller. */}
        {seguir ? (
          <Pressable onPress={() => abrir(seguir)} accessibilityRole="button" accessibilityLabel={`Seguir en ${seguir.nombre}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <Glass raised style={{ borderRadius: 26, padding: 18, gap: 6 }}>
              <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{`SEGUIR EN · ${seguir.tipo === 'chat' ? '💬 CHAT' : '🛠 TALLER'}`}</T>
              <T size={20} weight="bold" numberOfLines={2} maxScale={1.3}>{`📁 ${seguir.nombre}`}</T>
              {seguir.lugar ? <T size={12} weight="semibold" numberOfLines={1}>{`📍 ${seguir.lugar}`}</T> : null}
              {seguir.ruta ? <T size={11} tone="muted" numberOfLines={1} ellipsizeMode="middle">{seguir.ruta}</T> : null}
              {seguir.ultimaTitulo ? <T size={13} tone="muted" numberOfLines={2} maxScale={1.3}>{`«${seguir.ultimaTitulo}»`}</T> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <T size={12} tone="muted" style={{ flex: 1 }}>{`${cuantas(seguir)}${seguir.ultimaAt ? ` · ${haceCuanto(seguir.ultimaAt, Date.now())}` : ''}`}</T>
                <Pill small primary label="Abrir ➤" onPress={() => abrir(seguir)} />
              </View>
            </Glass>
          </Pressable>
        ) : null}

        <Collapsible title={`💬 Del chat (${delChat.length})`} detail="Conversaciones agrupadas por tema" open={abiertoChat} onToggle={() => setAbiertoChat((v) => !v)}>
        {projects.length === 0 ? (
          <EmptyState icon="folder" title="Sin proyectos del chat" text="Agrupa conversaciones por tema. Toca «Nuevo proyecto» para empezar." />
        ) : null}
        {restoChat.map((p) => fila(p, () => Alert.alert(`¿Borrar el proyecto «${p.nombre}»?`, 'Puedes deshacerlo unos segundos después de borrarlo.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => undo('Proyecto borrado', removeProject(p.id)) }])))}
        </Collapsible>

        <Collapsible title={`🛠 Del Taller (${delTaller.length})`} detail="Carpetas de código con su agente" open={abiertoTaller} onToggle={() => setAbiertoTaller((v) => !v)}>
        {!debian.installed && carpetas.length === 0 ? (
          <Card onPress={() => router.push('/taller')}>
            <IconTile name="down" size={44} />
            <View style={{ flex: 1, gap: 4 }}>
              <T weight="semibold" size={16}>Prepara el Taller</T>
              <T size={13} tone="muted">Proyectos de código con un agente (Claude Code, Codex…). Toca para ver qué falta.</T>
            </View>
          </Card>
        ) : delTaller.length === 0 ? (
          <T size={13} tone="muted" style={{ paddingHorizontal: 4 }}>Aún no tienes proyectos en el Taller. Créalos o clónalos desde el Taller.</T>
        ) : (
          <>
            {tallerVisible.map((p) => fila(p))}
            {restoTaller.length > ANTES ? <Chip label={verTodosTaller ? 'Ver menos' : `Ver los ${restoTaller.length} del Taller`} onPress={() => setVerTodosTaller((v) => !v)} /> : null}
          </>
        )}
        <View style={{ alignSelf: 'flex-start' }}><Chip label="Abrir el Taller ›" soft onPress={() => router.push('/taller')} /></View>
        </Collapsible>
      </ScrollView>

      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 }}>
        <Pill label="Nuevo proyecto" icon="plus" primary onPress={() => setOpen(true)} />
      </View>

      <Sheet open={open} onClose={closeSheet}>
        <View style={{ gap: 12, paddingTop: 4, paddingBottom: 8 }}>
          <T weight="bold" size={17}>Nuevo proyecto</T>
          <GlassInput
            value={name}
            onChangeText={setName}
            placeholder="Nombre del proyecto"
            onSubmitEditing={create}
            autoFocus
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Pill label="Cancelar" onPress={closeSheet} />
            <Pill label="Crear" primary onPress={create} disabled={!name.trim()} />
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}
