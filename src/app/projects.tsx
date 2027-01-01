import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View, Pressable } from 'react-native';
import { IconTile, Icon } from '@/components/icons';
import { Card } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { EmptyState, GlassInput, Pill } from '@/components/premium';
import { Sheet } from '@/components/sheet';
import { currentAgent } from '@/lib/engine';
import { useChat } from '@/store/chat';
import { usePalette } from '@/theme/use-palette';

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

  const create = () => {
    if (!name.trim()) return;
    addProject(name.trim());
    setName('');
    setOpen(false);
  };

  const openProject = (id: string) => {
    newConversation(currentAgent(), id);
    router.navigate('/chat');
  };

  return (
    <Screen tabs>
      <BackHeader title="Proyectos" subtitle="Conversaciones del chat agrupadas por tema" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 }}>
        {projects.length === 0 ? (
          <EmptyState
            icon="folder"
            title="Sin proyectos"
            text="Agrupa conversaciones por tema. Toca «Nuevo proyecto» para empezar."
          />
        ) : null}
        {projects.map((p) => {
          const n = conversations.filter((c) => c.projectId === p.id && c.messages.length > 0).length;
          return (
            <Card key={p.id} onPress={() => openProject(p.id)}>
              <IconTile name="folder" size={44} />
              <View style={{ flex: 1, gap: 4 }}>
                <T weight="semibold" size={16} numberOfLines={2} ellipsizeMode="tail">{p.name}</T>
                <T size={13} tone="muted">
                  {n === 0
                    ? 'Sin conversaciones · toca para empezar'
                    : `${n} ${n === 1 ? 'conversación' : 'conversaciones'}`}
                </T>
              </View>
              <Pressable
                onPress={() => undo('Proyecto borrado', removeProject(p.id))}
                accessibilityRole="button"
                accessibilityLabel={`Borrar ${p.name}`}
                hitSlop={8}
                style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' })}
              >
                <Icon name="trash" size={18} color={pal.muted} />
              </Pressable>
            </Card>
          );
        })}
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
