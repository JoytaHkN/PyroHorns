/**
 * Lectura de una conversación guardada del Taller: ver su texto, seleccionarlo y copiarlo sin abrirla en el chat.
 * Abrirla exige al agente quieto (cambia lo que él tiene delante); leerla no cambia nada, así que funciona aunque
 * el agente esté trabajando en otra conversación. Esta pantalla solo lee `useConvs`: nada de lo que hay aquí lo escribe.
 */
import { useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { FlatList, View } from 'react-native';
import { ReadOnlyItem } from '@/components/conversation-readonly';
import { useCopy } from '@/components/message-actions';
import { EmptyState } from '@/components/premium';
import { BackHeader, RoundButton, Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { AgentItem } from '@/lib/agent-chat';
import { conversationText } from '@/lib/taller-conversaciones';
import { shortTime } from '@/lib/time-label';
import { AGENT_NAME } from '@/store/agent';
import { useConvs } from '@/store/taller-conversaciones';

/** Con pocos mensajes se ve todo de una vez: los botones de «ir al final» solo estorban. */
const LONG = 6;

/** Separador fijo (uno nuevo en cada dibujo haría que la lista lo rehiciera entre cada mensaje). */
const Gap = () => <View style={{ height: 12 }} />;

export default function TallerLeer() {
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const conv = useConvs((s) => s.list.find((c) => c.id === id));
  const copy = useCopy();
  const list = useRef<FlatList<AgentItem>>(null);

  if (!conv) {
    return (
      <Screen>
        <BackHeader title="Leer conversación" />
        <View style={{ padding: 12 }}>
          <EmptyState icon="chat" title="Esa conversación ya no existe" text="Pudo eliminarse desde la lista de conversaciones." />
        </View>
      </Screen>
    );
  }

  const last = conv.items.length - 1;
  const copyAll = () => {
    const text = conversationText(conv.items, { user: 'Tú', agent: AGENT_NAME[conv.agent] });
    if (text) copy(text, 'Conversación copiada');
  };
  const hasText = conv.items.some((x) => x.kind === 'user' || x.kind === 'text');
  const goStart = () => list.current?.scrollToOffset({ offset: 0, animated: false });
  const goEnd = () => {
    if (last >= 0) list.current?.scrollToIndex({ index: last, viewPosition: 1, animated: false });
  };

  return (
    <Screen>
      <BackHeader
        title="Leer conversación"
        subtitle={`${AGENT_NAME[conv.agent]} · ${shortTime(conv.updatedAt)}`}
        right={hasText ? <RoundButton icon="copy" label="Copiar toda la conversación" onPress={copyAll} /> : undefined}
      />
      <View style={{ flex: 1 }}>
        <FlatList
          ref={list}
          data={conv.items}
          keyExtractor={(x, i) => `${x.id}:${i}`}
          renderItem={({ item }) => <ReadOnlyItem item={item} path={conv.path} />}
          ItemSeparatorComponent={Gap}
          ListHeaderComponent={
            <View style={{ gap: 4, paddingBottom: 14 }}>
              <T weight="semibold" numberOfLines={2}>{conv.title}</T>
              <T size={12} tone="muted">Solo lectura: mantén pulsado un texto para seleccionarlo o usa los iconos para copiar. No interrumpe al agente.</T>
            </View>
          }
          ListEmptyComponent={<T size={13} tone="muted">Esta conversación no tiene mensajes.</T>}
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 6, paddingBottom: 80 }}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={9}
          // Con alturas distintas, «ir al final» puede caer corto: se lleva cerca de donde debe estar, se deja dibujar y se repite.
          onScrollToIndexFailed={(info) => {
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index: info.index, viewPosition: 1, animated: false }), 120);
          }}
          keyboardShouldPersistTaps="handled"
        />
        {conv.items.length > LONG ? (
          <View style={{ position: 'absolute', right: 14, bottom: 14, gap: 8 }}>
            <RoundButton icon="up" label="Ir al principio" onPress={goStart} />
            <RoundButton icon="down" label="Ir al final" onPress={goEnd} />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
