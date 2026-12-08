import { router } from 'expo-router';
import { Switch, useToast } from 'heroui-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Group, Item } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { addDocument, embedModelPath } from '@/lib/doc-index';
import { EMBED_MODEL_ID } from '@/lib/documents';
import { errorSummary } from '@/lib/log';
import { useChat } from '@/store/chat';
import { downloadModel, useDownloads } from '@/store/downloads';
import { useSettings } from '@/store/settings';

/** «Mis documentos»: se leen en el teléfono y se guardan cifrados con las conversaciones. */
export default function Documentos() {
  const { toast } = useToast();
  const docs = useChat((s) => s.docs);
  const useDocs = useSettings((s) => s.useDocs);
  const active = useDownloads((s) => s.active);
  const [busy, setBusy] = useState<number | null>(null);
  const [, setReady] = useState(0);
  const model = embedModelPath();

  const add = async () => {
    setBusy(0);
    try {
      const doc = await addDocument(setBusy);
      if (doc) {
        useSettings.getState().setUseDocs(true);
        toast.show({ label: `Añadido: ${doc.name}` });
      }
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo añadir', description: e instanceof Error ? e.message : errorSummary(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Mis documentos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <T size={12} tone="muted">
          PDF, Word, EPUB, HTML o texto. Al preguntar, el modelo recibe solo los trozos que hablan de lo que preguntas. Los PDF que son
          fotos no se pueden leer.
        </T>
        <Group>
          {model ? (
            <Item
              first
              icon="plus"
              title={busy === null ? 'Añadir un documento' : `Leyendo… ${Math.round(busy * 100)} %`}
              subtitle="Los documentos largos tardan: unos segundos por página"
              onPress={busy === null ? () => void add() : undefined}
            />
          ) : (
            <Item
              first
              icon="down"
              title={active?.id === EMBED_MODEL_ID ? 'Descargando…' : 'Descargar el modelo de búsqueda (219 MB)'}
              subtitle="Una sola vez; funciona sin internet"
              onPress={active ? undefined : () => void downloadModel(EMBED_MODEL_ID).then(() => setReady((n) => n + 1))}
            />
          )}
          <Item icon="search" title="Buscar en ellos al preguntar" end={<Switch isSelected={useDocs} onSelectedChange={(v) => useSettings.getState().setUseDocs(v)} />} />
        </Group>
        {docs.length ? (
          <Group>
            {docs.map((d, i) => (
              <Item
                key={d.id}
                first={i === 0}
                icon="note"
                title={d.name}
                subtitle={`${d.chunks} fragmentos · ${d.active ? 'se usa' : 'apagado'}`}
                end={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Switch isSelected={d.active} onSelectedChange={(v) => useChat.getState().saveDoc({ ...d, active: v })} />
                    <Pressable onPress={() => useChat.getState().removeDoc(d.id)} accessibilityRole="button" accessibilityLabel={`Quitar ${d.name}`} hitSlop={8}>
                      <T size={13} tone="muted">
                        Quitar
                      </T>
                    </Pressable>
                  </View>
                }
              />
            ))}
          </Group>
        ) : null}
        <Group>
          <Item first icon="chat" title="Volver al chat" onPress={() => router.push('/chat')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
