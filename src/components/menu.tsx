/**
 * El menú (diseño A): sube desde abajo. Arriba la búsqueda y las conversaciones recientes; abajo, al alcance del pulgar, los
 * apartados de la app.
 */
import { router, usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { desktop } from '@/lib/desktop';
import { openFiles } from '@/lib/files-app';
import { forkConversation, shareConversation } from '@/lib/conversation-actions';
import { stop } from '@/lib/engine';
import { searchConversations, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { visit } from '@/store/visits';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { useGlass } from './glass';
import { Icon, Tile3D } from './icons';
import { PlasmaGradient } from './plasma';
import { Sheet } from './sheet';
import { T } from './text';
import { Alert } from '@/components/dialog';

interface Section {
  emoji: string;
  label: string;
  open?: () => void;
  /** Todavía no existe: se muestra con su etiqueta «pronto». */
  soon?: boolean;
}

/** Todo lo que pide la app (chat, Taller, Torrents…) corre en Debian (Alpine se eliminó). */
const terminal = () => router.push('/terminal/debian');

/**
 * El orden del menú (diseño A+, P142 — 5 grupos parejos): por lo que se quiere hacer, no por tipo de pantalla.
 * «Medios» agrupa lo que captura o reproduce (antes repartido entre Crear y Mi día); Conectores y Nubes pasan a
 * Sistema (son infraestructura, no creación); Auditoría vive dentro de Ajustes (es diagnóstico, no un apartado propio).
 */
const GROUPS: { title: string; items: Section[] }[] = [
  {
    title: 'Crear',
    items: [
      { emoji: '🛠️', label: 'Taller', open: () => router.push('/taller') },
      { emoji: '📂', label: 'Proyectos', open: () => router.push('/projects') },
      { emoji: '⌨️', label: 'Terminal', open: terminal },
      { emoji: '🧊', label: 'Modelo 3D', open: () => router.push('/modelo3d') },
      { emoji: '🧩', label: 'Artefactos', open: () => router.push('/artefactos') },
      { emoji: '✨', label: 'Habilidades', open: () => router.push('/habilidades') },
    ],
  },
  {
    title: 'Aprender',
    items: [
      { emoji: '📓', label: 'Cuadernos', open: () => router.push('/cuadernos') },
      { emoji: '🌍', label: 'Idiomas', open: () => router.push('/idiomas') },
      { emoji: '🔐', label: 'Ciberseguridad', open: () => router.push('/ciberseguridad') },
      { emoji: '🏕️', label: 'Supervivencia', open: () => router.push('/supervivencia') },
      { emoji: '☁️', label: 'Materia Drive', open: () => router.push('/materia-drive') },
    ],
  },
  {
    title: 'Mi día',
    items: [
      { emoji: '📝', label: 'Notas', open: () => router.push('/agenda') },
      { emoji: '📅', label: 'Agenda', open: () => router.push('/calendario') },
      { emoji: '💰', label: 'Finanzas', open: () => router.push('/finanzas') },
      { emoji: '❤️', label: 'Salud', open: () => router.push('/salud') },
      { emoji: '📁', label: 'Archivos', open: () => openFiles() },
    ],
  },
  {
    title: 'Medios',
    items: [
      { emoji: '📷', label: 'Escáner', open: () => router.push('/escaner') },
      { emoji: '✍️', label: 'Firmas y huellas', open: () => router.push('/sellos') },
      { emoji: '🎙️', label: 'Transcribir', open: () => router.push('/transcribir') },
      { emoji: '📺', label: 'Transmitir', open: () => router.push('/transmitir') },
      { emoji: '🧲', label: 'Torrents', open: () => router.push('/torrents') },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { emoji: '🧠', label: 'Modelos', open: () => router.push('/models') },
      { emoji: '📊', label: 'Uso', open: () => router.push('/uso') },
      { emoji: '🖥️', label: 'Mi PC', open: () => router.push('/mi-pc') },
      { emoji: '☁️', label: 'Nubes', open: () => router.push('/nubes') },
      { emoji: '🔌', label: 'Conectores', open: () => router.push('/conectores') },
      { emoji: '⚙️', label: 'Ajustes', open: () => router.push('/settings') },
    ],
  },
];

/** Lo que ya funciona en el paquete de escritorio; lo demás usa piezas de Android y se irá portando. */
const ON_DESKTOP = new Set(['Mi PC', 'Habilidades', 'Artefactos', 'Idiomas', 'Ciberseguridad', 'Notas', 'Finanzas', 'Supervivencia', 'Uso', 'Ajustes']);
const SHOWN = desktop ? GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => ON_DESKTOP.has(i.label)) })).filter((g) => g.items.length) : GROUPS;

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
      {/* Todos los apartados a la vista: antes quedaban en un recuadro de media pantalla y había que descubrirlos desplazando. */}
      <ScrollView style={{ flexGrow: 0, flexShrink: 1, maxHeight: '76%', borderTopWidth: 1, borderColor: look.border }} contentContainerStyle={{ paddingTop: 4 }}>
        {SHOWN.map((g) => (
          <View key={g.title}>
            <T size={10} weight="semibold" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1.2, marginTop: 8, marginLeft: 4 }}>
              {g.title}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {g.items.map((it) => (
                <Pressable
                  key={it.label}
                  onPress={() => {
                    if (it.soon) return Alert.alert(it.label, 'Todavía no está hecho; llega en una próxima versión.');
                    onClose();
                    it.open?.();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={it.soon ? `${it.label}, próximamente` : it.label}
                  style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 4, paddingVertical: 5, opacity: pressed ? 0.6 : it.soon ? 0.55 : 1 })}
                >
                  <Tile3D emoji={it.emoji} size={38} />
                  <T size={10} numberOfLines={1}>
                    {it.label}
                  </T>
                  {it.soon ? <T size={8} tone="muted">pronto</T> : null}
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </>
  );
}
