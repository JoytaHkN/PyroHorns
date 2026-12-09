/**
 * El menú (diseño A): sube desde abajo. Arriba la búsqueda y las conversaciones recientes; abajo, al alcance del pulgar, los
 * apartados de la app.
 */
import { router, usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { openFiles } from '@/lib/files-app';
import { stop } from '@/lib/engine';
import { searchConversations, useChat } from '@/store/chat';
import { visit } from '@/store/visits';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { useGlass } from './glass';
import { Icon, Tile3D } from './icons';
import { PlasmaGradient } from './plasma';
import { Sheet } from './sheet';
import { T } from './text';

const SECTIONS: { emoji: string; label: string; open: () => void }[] = [
  { emoji: '🛠️', label: 'Taller', open: () => router.push('/taller') },
  { emoji: '📚', label: 'Documentos', open: () => router.push('/documentos') },
  { emoji: '📝', label: 'Notas', open: () => router.push('/agenda') },
  { emoji: '📅', label: 'Agenda', open: () => router.push('/events') },
  { emoji: '📁', label: 'Archivos', open: () => openFiles() },
  { emoji: '🧠', label: 'Modelos', open: () => router.push('/models') },
  { emoji: '📂', label: 'Proyectos', open: () => router.push('/projects') },
  { emoji: '🐧', label: 'Alpine', open: () => router.push('/terminal/alpine') },
  { emoji: '⌨️', label: 'Debian', open: () => router.push('/terminal/debian') },
  { emoji: '⚙️', label: 'Ajustes', open: () => router.push('/settings') },
];

export function Menu({ open, onClose }: { open: boolean; onClose: () => void }) {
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

  const recent = useMemo(
    () => (open ? [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).filter((c) => !hits || hits.has(c.id)) : []),
    [open, conversations, hits],
  );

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

  return (
    <Sheet open={open} onClose={onClose} full>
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
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8, gap: 2 }}>
        {recent.length === 0 ? (
          <T size={13} tone="muted" style={{ paddingHorizontal: 12 }}>
            {q ? 'Sin resultados' : 'Aún no hay conversaciones'}
          </T>
        ) : (
          recent.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => openChat(c.id)}
              onLongPress={() => askDelete(c.id, c.title)}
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
        {recent.length > 0 && (
          <T size={11} tone="muted" style={{ paddingHorizontal: 12, marginTop: 4 }}>
            Mantén pulsado para borrar
          </T>
        )}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderColor: look.border, paddingTop: 8 }}>
        {SECTIONS.map((s) => (
          <Pressable
            key={s.label}
            onPress={() => {
              onClose();
              s.open();
            }}
            accessibilityRole="button"
            accessibilityLabel={s.label}
            style={({ pressed }) => ({ width: '20%', alignItems: 'center', gap: 4, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
          >
            <Tile3D emoji={s.emoji} size={40} />
            <T size={10} numberOfLines={1}>
              {s.label}
            </T>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
