/** El menú: sube desde abajo. Muestra la búsqueda y el historial de conversaciones. Los apartados de la app están en la pestaña «Explorar». */
import { router, usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { forkConversation, shareConversation } from '@/lib/conversation-actions';
import { stop } from '@/lib/engine';
import { searchConversations, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { visit } from '@/store/visits';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { useGlass } from './glass';
import { Icon } from './icons';
import { PlasmaGradient } from './plasma';
import { Sheet } from './sheet';
import { T } from './text';
import { Alert } from '@/components/dialog';

export function Menu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} full>
      <MenuContent open={open} onClose={onClose} />
    </Sheet>
  );
}

/** Lo de dentro del menú: va en la hoja (teléfono) o fijo a un lado (tablet apaisada). */
export function MenuContent({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pal = usePalette();
  const look = useGlass();
  const path = usePathname();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Set<string> | null>(null);
  const conversations = useChat((s) => s.conversations);
  const activeId = useChat((s) => s.activeId);

  // Búsqueda en títulos y mensajes (FTS5 en Android), con 200 ms de espera mientras escribes.
  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setHits(null);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      searchConversations(term)
        .then((ids) => alive && setHits(new Set(ids)))
        .catch(() => alive && setHits(new Set()));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  const archived = useSettings((s) => s.archived);
  const [showArchived, setShowArchived] = useState(false);
  // Las archivadas se esconden, salvo al buscar (si no, parecerían perdidas).
  const recent = useMemo(
    () => (open ? [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).filter((c) => (hits ? hits.has(c.id) : archived.includes(c.id) === showArchived)) : []),
    [open, conversations, hits, archived, showArchived],
  );
  const hiddenCount = conversations.filter((c) => archived.includes(c.id)).length;

  const openChat = (id: string) => {
    visit(id);
    onClose();
    if (path !== '/chat') router.navigate('/chat');
  };
  const askDelete = (id: string, title: string) =>
    Alert.alert('¿Borrar la conversación?', `«${title}» se eliminará de este dispositivo. No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          stop(id);
          useChat.getState().remove(id);
        },
      },
    ]);
  const actions = (id: string, title: string) =>
    Alert.alert(title, undefined, [
      { text: archived.includes(id) ? 'Sacar del archivo' : 'Archivar', onPress: () => useSettings.getState().toggleArchived(id) },
      {
        text: 'Bifurcar (copia para seguir por otro lado)',
        onPress: () => {
          const fork = forkConversation(id);
          if (fork) openChat(fork);
        },
      },
      { text: 'Compartir', onPress: () => shareConversation(id) },
      { text: 'Borrar', style: 'destructive', onPress: () => askDelete(id, title) },
      { text: 'Cancelar', style: 'cancel' },
    ]);

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: look.chip, borderRadius: 14, borderWidth: 1, borderColor: look.border, paddingHorizontal: 12 }}>
        <Icon name="search" size={18} color={pal.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar conversaciones"
          accessibilityLabel="Buscar conversaciones"
          placeholderTextColor={pal.muted}
          style={{ flex: 1, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingVertical: 8, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) } as object}
        />
      </View>
      <ScrollView style={{ flex: 1, minHeight: 120 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8, gap: 2 }}>
        {recent.length === 0 ? (
          <T size={13} tone="muted" style={{ paddingHorizontal: 12 }}>
            {q ? 'Sin resultados' : 'Aún no hay conversaciones'}
          </T>
        ) : (
          recent.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => openChat(c.id)}
              onLongPress={() => actions(c.id, c.title)}
              accessibilityRole="button"
              accessibilityLabel={c.title}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 14, backgroundColor: c.id === activeId || pressed ? pal.surface2 : 'transparent' })}
            >
              <Icon name="chat" size={18} color={pal.muted} />
              <T numberOfLines={1} weight={c.id === activeId ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                {c.title}
              </T>
              {c.id === activeId ? <PlasmaGradient style={{ width: 4, height: 18, borderRadius: 2 }} /> : null}
            </Pressable>
          ))
        )}
        {!hits && (hiddenCount > 0 || showArchived) ? (
          <Pressable onPress={() => setShowArchived((v) => !v)} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
            <T size={13} weight="semibold">{showArchived ? '‹ Volver a las conversaciones' : `🗂️ Archivadas (${hiddenCount})`}</T>
          </Pressable>
        ) : null}
        {recent.length > 0 && (
          <T size={11} tone="muted" style={{ paddingHorizontal: 12, marginTop: 4 }}>
            Mantén pulsada una para archivar, bifurcar o borrar
          </T>
        )}
      </ScrollView>
    </>
  );
}
