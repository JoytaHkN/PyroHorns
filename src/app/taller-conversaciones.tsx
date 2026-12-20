/** Conversaciones guardadas del Taller para un proyecto: activas y archivadas en una misma pantalla. */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Group, Item } from '@/components/list';
import { Chip, EmptyState, GlassInput, Pill, SearchBar } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { T } from '@/components/text';
import { canResume, filterConvs, lastLine, ofProject, slotKey, slotOf, type TallerConv } from '@/lib/taller-conversaciones';
import { AGENT_NAME, useAgent } from '@/store/agent';
import { useConvs } from '@/store/taller-conversaciones';

const when = (t: number) => {
  const d = new Date(t);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay ? d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
};

export default function TallerConversaciones() {
  const { path = '', name = '', slot = '1' } = useLocalSearchParams<{ path?: string; name?: string; slot?: string }>();
  // Cada conversación en paralelo tiene su propio chat en vivo; esta pantalla abre en la que la llamó.
  const key = slotKey(path, Number(slot) || 1);
  const list = useConvs((s) => s.list);
  const actives = useConvs((s) => s.active);
  const activeId = actives[key];
  /** Clave del chat en vivo donde está abierta una conversación (cualquiera de las del proyecto), si lo está. */
  const liveKey = (id: string) => Object.entries(actives).find(([, v]) => v === id)?.[0];
  const [tab, setTab] = useState<'activas' | 'archivadas'>('activas');
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<TallerConv | null>(null);
  const [renaming, setRenaming] = useState<TallerConv | null>(null);
  const [title, setTitle] = useState('');

  const shown = useMemo(() => filterConvs(ofProject(list, path, tab === 'archivadas'), query), [list, path, tab, query]);
  const counts = useMemo(() => ({ a: ofProject(list, path, false).length, r: ofProject(list, path, true).length }), [list, path]);

  const open = (c: TallerConv) => {
    const go = () => {
      const elsewhere = liveKey(c.id);
      if (elsewhere && elsewhere !== key) return Alert.alert('Ya está abierta', `Esta conversación ya está abierta en la conversación ${slotOf(elsewhere)} del proyecto. Cámbiate a esa para verla.`);
      if (useAgent.getState().openConv(key, c.id)) router.back();
      else Alert.alert('No se pudo abrir', useAgent.getState().chats[key]?.busy ? 'El agente está trabajando: detenlo primero.' : 'No se pudo guardar la conversación actual, así que no se cambió nada.');
    };
    if (c.id === activeId || canResume(c)) return go();
    Alert.alert('Solo para leer', `${AGENT_NAME[c.agent]} ya no conserva esta sesión. Puedes leerla; si escribes, empezará una sesión nueva sin este contexto.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Abrir', onPress: go },
    ]);
  };

  const confirmDelete = (c: TallerConv) =>
    Alert.alert('Eliminar conversación', `«${c.title}» se borrará de este teléfono y no se puede recuperar.${liveKey(c.id) ? ' Está abierta: ese chat quedará vacío.' : ''}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          const live = liveKey(c.id);
          if (live) useAgent.getState().discard(live);
          useConvs.getState().remove(c.id);
        },
      },
    ]);

  const saveName = () => {
    if (renaming) useConvs.getState().rename(renaming.id, title);
    setRenaming(null);
  };

  return (
    <Screen keyboard>
      <BackHeader title="Conversaciones" subtitle={name || path} />
      <View style={{ paddingHorizontal: 12, gap: 10, paddingBottom: 6 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={`Activas · ${counts.a}`} soft={tab !== 'activas'} onPress={() => setTab('activas')} />
          <Chip label={`Archivadas · ${counts.r}`} soft={tab !== 'archivadas'} onPress={() => setTab('archivadas')} />
        </View>
        <View style={{ flexDirection: 'row' }}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar en las conversaciones" />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        {shown.length ? (
          <Group>
            {shown.map((c, i) => (
              <Item
                key={c.id}
                first={i === 0}
                icon="chat"
                title={c.title}
                subtitle={`${AGENT_NAME[c.agent]} · ${when(c.updatedAt)}${lastLine(c.items) ? `\n${lastLine(c.items)}` : ''}`}
                end={liveKey(c.id) ? <Chip soft label={liveKey(c.id) === key ? 'Abierta' : `Abierta en la ${slotOf(liveKey(c.id)!)}`} /> : c.archived ? <Chip soft label="Archivada" /> : undefined}
                onPress={() => open(c)}
                onLongPress={() => setMenu(c)}
              />
            ))}
          </Group>
        ) : (
          <EmptyState
            icon="chat"
            title={query.trim().length > 1 ? 'Sin resultados' : tab === 'activas' ? 'Aún no hay conversaciones' : 'No hay archivadas'}
            text={tab === 'activas' ? 'Al tocar «Nueva conversación», la actual queda aquí para retomarla.' : 'Mantén pulsada una conversación para archivarla.'}
          />
        )}
        {shown.length ? <T size={11} tone="muted" style={{ textAlign: 'center' }}>Toca para abrir. Mantén pulsada para renombrar, archivar o eliminar.</T> : null}
      </ScrollView>

      <Sheet open={!!menu} onClose={() => setMenu(null)}>
        {menu ? (
          <View style={{ gap: 10, paddingTop: 4, paddingBottom: 8 }}>
            <T weight="bold" size={16} numberOfLines={2}>{menu.title}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pill small label="Abrir" icon="chat" primary onPress={() => { const c = menu; setMenu(null); open(c); }} />
              <Pill small label="Renombrar" icon="edit" onPress={() => { setTitle(menu.title); setRenaming(menu); setMenu(null); }} />
              {!liveKey(menu.id) ? (
                <Pill small label={menu.archived ? 'Desarchivar' : 'Archivar'} icon="box" onPress={() => { useConvs.getState().archive(menu.id, !menu.archived); setMenu(null); }} />
              ) : null}
            </View>
            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 4 }} />
            <View style={{ flexDirection: 'row' }}>
              <Pill small danger label="Eliminar…" icon="trash" onPress={() => { const c = menu; setMenu(null); confirmDelete(c); }} />
            </View>
          </View>
        ) : null}
      </Sheet>

      <Sheet open={!!renaming} onClose={() => setRenaming(null)}>
        <View style={{ gap: 12, paddingTop: 4, paddingBottom: 8 }}>
          <T weight="bold" size={17}>Renombrar conversación</T>
          <GlassInput value={title} onChangeText={setTitle} placeholder="Título" onSubmitEditing={saveName} autoFocus />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Pill label="Cancelar" onPress={() => setRenaming(null)} />
            <Pill label="Guardar" primary onPress={saveName} disabled={!title.trim()} />
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}
