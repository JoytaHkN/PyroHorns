import { router, useLocalSearchParams } from 'expo-router';
import { Button, Input } from 'heroui-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Markdown } from '@/components/markdown';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { uid, useChat } from '@/store/chat';
import type { AgendaItem } from '@/types/chat';

/** Una nota propia (F28-1): título, texto en Markdown y vista previa. Se guarda sola al salir. */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useChat((s) => s.items.find((i) => i.id === id && i.kind === 'note'));
  const save = useChat((s) => s.saveItem);
  const remove = useChat((s) => s.removeItem);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.text ?? '');
  const [preview, setPreview] = useState(false);
  const noteId = useRef(existing?.id ?? uid());

  const dirty = title !== (existing?.title ?? '') || body !== (existing?.text ?? '');
  const empty = !title.trim() && !body.trim();
  const state = useRef({ title, body, dirty, empty, deleted: false });
  state.current = { ...state.current, title, body, dirty, empty };

  const commit = () => {
    const s = state.current;
    if (s.deleted || !s.dirty || s.empty) return;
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
          {existing ? (
            <Button size="sm" variant="danger" onPress={askDelete}>
              <Button.Label>Borrar</Button.Label>
            </Button>
          ) : null}
        </View>
        <T size={12} tone="muted">
          Se guarda sola al salir. Todo queda cifrado en el teléfono. Puedes buscarla desde el chat: «busca en mis notas …».
        </T>
      </ScrollView>
    </Screen>
  );
}
