/** El menú: sube desde abajo. Muestra los apartados de la app y, plegados, la búsqueda y el historial de conversaciones (P122). */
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
import { PdfChats } from './pdf-chats';
import { PlasmaGradient } from './plasma';
import { Pill } from './premium';
import { Sheet } from './sheet';
import { T } from './text';
import { Alert } from '@/components/dialog';

export function Menu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} full>
      <MenuContent open={open} onClose={onClose} mapa />
    </Sheet>
  );
}

/** Lo de dentro del menú: va en la hoja (teléfono) o fijo a un lado (tablet apaisada). */
/** Apartados del menú de la app (teléfono): un toque y estás ahí, desde cualquier pantalla. */
const APARTADOS: { emoji: string; nombre: string; ruta: '/chat' | '/taller' | '/projects' | '/finanzas' | '/agenda' | '/aprender' | '/models' | '/uso' | '/explorar' | '/mi-pc' | '/mi-perfil' }[] = [
  { emoji: '💬', nombre: 'Chat', ruta: '/chat' },
  { emoji: '🛠', nombre: 'Taller', ruta: '/taller' },
  { emoji: '📁', nombre: 'Proyectos', ruta: '/projects' },
  { emoji: '💰', nombre: 'Finanzas', ruta: '/finanzas' },
  { emoji: '📅', nombre: 'Agenda y notas', ruta: '/agenda' },
  { emoji: '🎓', nombre: 'Aprender', ruta: '/aprender' },
  { emoji: '🧩', nombre: 'Modelos', ruta: '/models' },
  { emoji: '📊', nombre: 'Uso', ruta: '/uso' },
  { emoji: '🧭', nombre: 'Explorar', ruta: '/explorar' },
  { emoji: '🖥', nombre: 'Mi PC', ruta: '/mi-pc' },
  { emoji: '⚙️', nombre: 'Perfil', ruta: '/mi-perfil' },
];

/** `mapa`: en el teléfono, apartados arriba y el historial plegado; sin `mapa` (lateral de tableta) es solo el historial. */
export function MenuContent({ open, onClose, mapa = false }: { open: boolean; onClose: () => void; mapa?: boolean }) {
  const pal = usePalette();
  const look = useGlass();
  const path = usePathname();
  const [q, setQ] = useState('');
  const [historial, setHistorial] = useState(false);
  const verHistorial = !mapa || historial;
  const irA = (ruta: (typeof APARTADOS)[number]['ruta']) => {
    onClose();
    if (path !== ruta) router.navigate(ruta);
  };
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

  // P041: pulsación larga → «Seleccionar» con casillas, para llevar varias conversaciones a un PDF.
  const [sel, setSel] = useState<Set<string> | null>(null);
  // P116: si una conversación marcada se borra (o archiva), deja de contarse como marcada.
  useEffect(() => {
    setSel((s) => {
      if (!s) return s;
      const vivas = new Set(conversations.map((c) => c.id));
      const quedan = [...s].filter((id) => vivas.has(id));
      return quedan.length === s.size ? s : quedan.length ? new Set(quedan) : null;
    });
  }, [conversations]);
  const [pdf, setPdf] = useState<string[] | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => {
    if (!open) setSel(null);
  }, [open]);
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allOn = !!sel && recent.length > 0 && recent.every((c) => sel.has(c.id));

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
      { text: 'Cambiar el nombre', onPress: () => setRenaming({ id, title }) },
      { text: 'Compartir', onPress: () => shareConversation(id) },
      { text: 'Borrar', style: 'destructive', onPress: () => askDelete(id, title) },
      { text: 'Cancelar', style: 'cancel' },
    ]);

  return (
    <>
      {mapa ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 6 }}>
            {APARTADOS.map((a) => (
              <Pressable
                key={a.ruta}
                onPress={() => irA(a.ruta)}
                accessibilityRole="button"
                accessibilityLabel={a.nombre}
                style={({ pressed }) => ({ width: '31%', flexGrow: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 16, paddingVertical: 8, backgroundColor: path === a.ruta || pressed ? pal.surface2 : look.chip, borderWidth: 1, borderColor: look.border })}
              >
                <T size={22} maxScale={1.2}>{a.emoji}</T>
                <T size={12} weight={path === a.ruta ? 'semibold' : 'regular'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxScale={1.2}>{a.nombre}</T>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setHistorial((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: historial }} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 6 }}>
            <T size={15} weight="semibold" style={{ flex: 1 }} maxScale={1.3}>{`🕘 Chats recientes (${conversations.length})`}</T>
            <T size={14} tone="muted">{historial ? '▴' : '▾'}</T>
          </Pressable>
        </>
      ) : null}
      {verHistorial ? (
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
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Borrar la búsqueda" hitSlop={8} style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
            <T size={16} tone="muted">✕</T>
          </Pressable>
        ) : null}
      </View>
      {sel ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 10 }}>
          <Pressable onPress={() => setSel(null)} accessibilityRole="button" accessibilityLabel="Cancelar la selección" hitSlop={8} style={{ padding: 4 }}>
            <Icon name="close" size={18} color={pal.muted} />
          </Pressable>
          <T size={14} weight="semibold" maxScale={1.2} style={{ flex: 1, minWidth: 0 }}>{`${sel.size} ${sel.size === 1 ? 'marcada' : 'marcadas'}`}</T>
          <Pressable onPress={() => setSel(allOn ? new Set() : new Set(recent.map((c) => c.id)))} accessibilityRole="button" hitSlop={8} style={{ padding: 4 }}>
            <T size={13} weight="semibold" style={{ color: pal.ink }}>{allOn ? 'Ninguna' : 'Todas'}</T>
          </Pressable>
          {sel.size === 1 ? (
            <Pressable
              onPress={() => {
                const c = conversations.find((x) => sel.has(x.id));
                if (c) actions(c.id, c.title);
              }}
              accessibilityRole="button"
              accessibilityLabel="Más acciones: archivar, bifurcar, compartir o borrar"
              hitSlop={8}
              style={{ padding: 4 }}
            >
              <T size={16} weight="bold">⋯</T>
            </Pressable>
          ) : null}
          <Pill small primary icon="down" label="PDF" disabled={sel.size === 0} onPress={() => setPdf([...sel])} />
        </View>
      ) : null}
      <ScrollView style={{ flex: 1, minHeight: 120 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8, gap: 2 }}>
        {recent.length === 0 ? (
          <T size={13} tone="muted" style={{ paddingHorizontal: 12 }}>
            {q ? 'Sin resultados' : 'Aún no hay conversaciones'}
          </T>
        ) : (
          recent.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => (sel ? toggle(c.id) : openChat(c.id))}
              onLongPress={() => (sel ? toggle(c.id) : setSel(new Set([c.id])))}
              accessibilityRole={sel ? 'checkbox' : 'button'}
              {...(sel ? { accessibilityState: { checked: sel.has(c.id) } } : {})}
              accessibilityLabel={c.title}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 14, backgroundColor: c.id === activeId || pressed ? pal.surface2 : 'transparent' })}
            >
              {sel ? <T size={17} style={{ width: 18, textAlign: 'center' }}>{sel.has(c.id) ? '☑' : '☐'}</T> : <Icon name="chat" size={18} color={pal.muted} />}
              <T numberOfLines={1} weight={c.id === activeId ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                {c.title}
              </T>
              {c.id === activeId ? <PlasmaGradient style={{ width: 4, height: 18, borderRadius: 2 }} /> : null}
            </Pressable>
          ))
        )}
        {!hits && (hiddenCount > 0 || showArchived) ? (
          <Pressable hitSlop={8} onPress={() => setShowArchived((v) => !v)} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
            <T size={13} weight="semibold">{showArchived ? '‹ Volver a las conversaciones' : `🗂️ Archivadas (${hiddenCount})`}</T>
          </Pressable>
        ) : null}
        {recent.length > 0 && (
          <T size={11} tone="muted" style={{ paddingHorizontal: 12, marginTop: 4 }}>
            {sel ? 'Toca para marcar; «⋯» con una sola marcada para archivar, bifurcar o borrar' : 'Mantén pulsada una para seleccionar (PDF de varias), archivar, bifurcar o borrar'}
          </T>
        )}
      </ScrollView>
        </>
      ) : null}
      <Sheet open={!!renaming} onClose={() => setRenaming(null)}>
        <View style={{ gap: 12, paddingTop: 4, paddingBottom: 8 }}>
          <T weight="bold" size={17}>Nombre de la conversación</T>
          <TextInput
            value={renaming?.title ?? ''}
            onChangeText={(title) => setRenaming((r) => (r ? { ...r, title } : r))}
            onSubmitEditing={() => {
              if (renaming?.title.trim()) useChat.getState().rename(renaming.id, renaming.title.trim());
              setRenaming(null);
            }}
            autoFocus
            selectTextOnFocus
            accessibilityLabel="Nombre de la conversación"
            placeholderTextColor={pal.muted}
            style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, color: pal.text, fontFamily: fonts.ui, fontSize: 16 }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Pill label="Cancelar" onPress={() => setRenaming(null)} />
            <Pill
              label="Guardar"
              primary
              disabled={!renaming?.title.trim()}
              onPress={() => {
                if (renaming?.title.trim()) useChat.getState().rename(renaming.id, renaming.title.trim());
                setRenaming(null);
              }}
            />
          </View>
        </View>
      </Sheet>
      <PdfChats ids={pdf ?? []} open={!!pdf} onClose={() => setPdf(null)} onDone={() => setSel(null)} />
    </>
  );
}
