import { router, useLocalSearchParams } from 'expo-router';
import { Button, Input } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Markdown } from '@/components/markdown';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { uid, useChat } from '@/store/chat';
import { useIncoming } from '@/store/incoming';
import type { AgendaItem } from '@/types/chat';

/** Una nota propia (F28-1): título, texto en Markdown y vista previa. Se guarda sola al salir. */
export default function NoteScreen() {
  const { id, incoming } = useLocalSearchParams<{ id?: string; incoming?: string }>();
  const existing = useChat((s) => s.items.find((i) => i.id === id && i.kind === 'note'));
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
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Input value={title} onChangeText={setTitle} placeholder="Título (opcional)" accessibilityLabel="Título de la nota" />
        {preview ? (
          <View style={{ minHeight: 200 }}>{body.trim() ? <Markdown text={body} /> : <T tone="muted">Nada que ver todavía.</T>}</View>
        ) : (
          <Input
            value={body}
            onChangeText={setBody}
            placeholder="Escribe aquí. Admite Markdown: # títulos, **negrita**, listas."
            accessibilityLabel="Texto de la nota"
            multiline
            textAlignVertical="top"
            style={{ minHeight: 220 }}
          />
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button size="sm" variant="secondary" onPress={() => setPreview((v) => !v)}>
            <Button.Label>{preview ? 'Editar' : 'Vista previa'}</Button.Label>
          </Button>
          {fromOutside && !existing ? (
            <Button
              size="sm"
              onPress={() => {
                state.current.confirmed = true;
                commit();
                router.back();
              }}
            >
              <Button.Label>Guardar nota</Button.Label>
            </Button>
          ) : null}
          {existing ? (
            <Button size="sm" variant="danger" onPress={askDelete}>
              <Button.Label>Borrar</Button.Label>
            </Button>
          ) : null}
        </View>
        <T size={12} tone="muted">
          {fromOutside && !existing ? 'Llegó de otra app: revísalo y toca «Guardar nota». Si sales sin guardar, se descarta. ' : 'Se guarda sola al salir. '}Todo queda cifrado en el teléfono. Puedes buscarla desde el chat: «busca en mis notas …».
        </T>
      </ScrollView>
    </Screen>
  );
}
