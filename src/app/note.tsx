import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { Chip, GlassInput, Pill, SectionRow } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { backlinks, linksOf } from '@/lib/note-links';
import { BOARD, boardTag, moveToColumn, newSubpageTitle, parentTitle, subpages } from '@/lib/note-tools';
import { noteTitle } from '@/lib/notes';
import { uid, useChat } from '@/store/chat';
import { useIncoming } from '@/store/incoming';
import type { AgendaItem } from '@/types/chat';
import { Alert } from '@/components/dialog';

/** Una nota propia (F28-1): título, texto en Markdown y vista previa. Se guarda sola al salir. */
export default function NoteScreen() {
  const { id, incoming } = useLocalSearchParams<{ id?: string; incoming?: string }>();
  const existing = useChat((s) => s.items.find((i) => i.id === id && i.kind === 'note'));
  const items = useChat((s) => s.items);
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  // Texto que llegó de otra app: se muestra para que lo revises y lo guardes tú (S11); no se guarda solo.
  const shared = useRef(incoming ? useIncoming.getState().take() : null);
  const fromOutside = !!incoming;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.text ?? shared.current ?? '');
  const [preview, setPreview] = useState(false);
  const noteId = useRef(existing?.id ?? uid());

  const dirty = title !== (existing?.title ?? '') || body !== (existing?.text ?? '') || (!existing && !!shared.current);
  const empty = !title.trim() && !body.trim();
  const state = useRef({ title, body, dirty, empty, deleted: false, confirmed: false });
  state.current = { ...state.current, title, body, dirty, empty };

  const commit = () => {
    const s = state.current;
    if (s.deleted || !s.dirty || s.empty || (fromOutside && !s.confirmed)) return;
    const now = Date.now();
    const item: AgendaItem = {
      id: noteId.current,
      kind: 'note',
      text: s.body,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(s.title.trim() ? { title: s.title.trim() } : {}),
    };
    save(item);
  };

  // Guarda al salir de la pantalla, también con el botón «atrás» del teléfono.
  useEffect(() => () => commit(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Y al pasar a otro apartado desde el menú, que deja esta pantalla abierta detrás.
  useFocusEffect(useCallback(() => () => commit(), [])); // eslint-disable-line react-hooks/exhaustive-deps

  // F28-3: lo que enlaza esta nota y quién la enlaza, calculado con lo que se está escribiendo.
  const draft: AgendaItem = { id: noteId.current, kind: 'note', text: body, createdAt: existing?.createdAt ?? 0, ...(title.trim() ? { title: title.trim() } : {}) };
  const links = linksOf(items, draft);
  const mentions = noteTitle(draft) ? backlinks(items, draft) : [];

  const ownTitle = title.trim();
  const children = subpages(items, ownTitle);
  const parent = parentTitle(ownTitle);
  const parentNote = parent ? items.find((i) => i.kind === 'note' && i.title === parent) : undefined;
  const column = boardTag(body);

  /** Guarda lo escrito antes de ir a otra nota, para que sus enlaces y retroenlaces ya cuenten. */
  const openNote = (target: string) => {
    commit();
    router.push({ pathname: '/note', params: { id: target } });
  };
  const createLinked = (linkTitle: string) => {
    commit();
    const now = Date.now();
    const created = uid();
    save({ id: created, kind: 'note', title: linkTitle, text: '', createdAt: now, updatedAt: now });
    router.push({ pathname: '/note', params: { id: created } });
  };

  const askDelete = () => {
    Alert.alert('¿Borrar la nota?', 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          state.current.deleted = true;
          if (existing) remove(existing.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <Screen>
      <BackHeader title={existing ? 'Nota' : 'Nueva nota'} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
        <GlassInput big value={title} onChangeText={setTitle} placeholder="Título" accessibilityLabel="Título de la nota" />
        {preview ? (
          <Glass raised style={{ borderRadius: 24 }}>
            <View style={{ minHeight: 220, padding: 16 }}>{body.trim() ? <Markdown text={body} /> : <T tone="muted">Nada que ver todavía.</T>}</View>
          </Glass>
        ) : (
          <GlassInput
            value={body}
            onChangeText={setBody}
            placeholder="Escribe aquí. Admite Markdown: # títulos, **negrita**, listas, [[enlaces a otras notas]]."
            accessibilityLabel="Texto de la nota"
            multiline
            minHeight={240}
          />
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Pill small label={preview ? 'Editar' : 'Vista previa'} icon={preview ? 'chat' : 'search'} onPress={() => setPreview((v) => !v)} />
          {fromOutside && !existing ? (
            <Pill
              small
              primary
              label="Guardar nota"
              icon="check"
              onPress={() => {
                state.current.confirmed = true;
                commit();
                router.back();
              }}
            />
          ) : null}
          {existing ? <Pill small danger label="Borrar" icon="trash" onPress={askDelete} /> : null}
        </View>

        <View style={{ gap: 8 }}>
          <SectionRow title="Tablero" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BOARD.map((c) => (
              <Chip key={c.tag} label={column === c.tag ? `✓ ${c.label}` : c.label} soft={column !== c.tag} onPress={() => setBody((text) => moveToColumn(text, column === c.tag ? null : c.tag))} />
            ))}
          </View>
        </View>

        {ownTitle ? (
          <View style={{ gap: 8 }}>
            <SectionRow title="Páginas" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {parentNote ? <Chip icon="back" label={parent!} onPress={() => openNote(parentNote.id)} /> : null}
              {children.map((child) => (
                <Chip key={child.id} icon="note" label={child.title!.slice(ownTitle.length + 3)} onPress={() => openNote(child.id)} />
              ))}
              <Chip icon="plus" soft label="Nueva subpágina" onPress={() => createLinked(newSubpageTitle(items, ownTitle))} />
            </View>
          </View>
        ) : null}

        {links.resolved.length || links.missing.length ? (
          <View style={{ gap: 8 }}>
            <SectionRow title="Enlaces" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {links.resolved.map((target) => (
                <Chip key={target.id} icon="branch" label={noteTitle(target) || 'Sin título'} onPress={() => openNote(target.id)} />
              ))}
              {links.missing.map((missing) => (
                <Chip key={missing} icon="plus" soft label={`Crear «${missing}»`} onPress={() => createLinked(missing)} />
              ))}
            </View>
          </View>
        ) : null}
        {mentions.length ? (
          <View style={{ gap: 8 }}>
            <SectionRow title="Mencionada en" />
            <Group>
              {mentions.map((from, i) => (
                <Item key={from.id} first={i === 0} icon="branch" title={noteTitle(from) || 'Sin título'} onPress={() => openNote(from.id)} />
              ))}
            </Group>
          </View>
        ) : null}

        <T size={12} tone="muted" style={{ textAlign: 'center' }}>
          {fromOutside && !existing ? 'Llegó de otra app: revísalo y toca «Guardar nota». Si sales sin guardar, se descarta. ' : 'Se guarda sola al salir. '}
          Todo queda cifrado en el teléfono. Enlaza otra nota con [[su título]].
        </T>
      </ScrollView>
    </Screen>
  );
}
