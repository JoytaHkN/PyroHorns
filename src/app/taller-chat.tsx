import { filterObscuredTouches, hasAllFilesAccess } from '@pyrohorns/llama';
import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from '@/components/glass';
import { Icon } from '@/components/icons';
import { Markdown } from '@/components/markdown';
import { Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { AgentItem } from '@/lib/agent-chat';
import { ACCESS, claudeCommand, sessionName } from '@/lib/workshop';
import { useAgent } from '@/store/agent';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const STATUS = { running: 'En curso…', ask: 'Espera tu permiso', done: 'Hecho', error: 'Falló', denied: 'No permitido' };

function Button({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ borderRadius: 999, paddingHorizontal: 16, paddingVertical: 7, backgroundColor: strong ? pal.ink : pal.surface2 }}>
      <T size={13} weight="semibold" style={strong ? { color: pal.bg } : undefined}>{label}</T>
    </Pressable>
  );
}

function Row({ item, path }: { item: AgentItem; path: string }) {
  const pal = usePalette();
  const answer = useAgent((s) => s.answer);
  if (item.kind === 'user')
    return (
      <Glass fire style={{ alignSelf: 'flex-end', maxWidth: '90%', borderRadius: 16, padding: 10 }}>
        <T selectable>{item.text}</T>
      </Glass>
    );
  if (item.kind === 'text') return <Markdown text={item.text} />;
  if (item.kind === 'note') return <T size={13} tone="muted" selectable>{item.text}</T>;
  return (
    <Glass style={{ borderRadius: 14, padding: 10, gap: 6 }}>
      <T size={13} weight="semibold">{`${item.name} · ${STATUS[item.status]}`}</T>
      <T size={12} weight="mono" selectable numberOfLines={item.status === 'ask' ? 14 : 3}>{item.detail}</T>
      {item.output && item.status !== 'ask' ? <T size={12} tone="muted" numberOfLines={5} selectable style={{ color: pal.muted }}>{item.output}</T> : null}
      {item.status === 'ask' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Permitir" strong onPress={() => answer(path, item.id, true)} />
          <Button label="No" onPress={() => answer(path, item.id, false)} />
        </View>
      ) : null}
    </Glass>
  );
}

/** Chat del Taller: Claude Code en un proyecto, separado de las conversaciones generales. */
export default function WorkshopChat() {
  const { path = '', name = '' } = useLocalSearchParams<{ path: string; name?: string }>();
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const chat = useAgent((s) => s.chats[path]);
  const { send, stop, reset } = useAgent.getState();
  const options = useSettings((s) => s.workshop);
  const resumes = useSettings((s) => !!s.agentSessions[path]);
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const [text, setText] = useState('');
  const list = useRef<FlatList>(null);
  const items = chat?.items ?? [];
  const waiting = items.some((x) => x.kind === 'tool' && x.status === 'ask');
  // S15: con algo por aprobar, se ignoran los toques que lleguen con otra app tapando la pantalla.
  useEffect(() => {
    if (!waiting) return;
    filterObscuredTouches(true);
    return () => filterObscuredTouches(false);
  }, [waiting]);

  const submit = () => {
    if (!text.trim() || !path || chat?.busy) return;
    send(path, text.trim(), share);
    setText('');
  };
  const terminal = () => {
    const session = sessionName(path);
    terminalQueue(`debian#${session}`, `${claudeCommand(path, options)}\r`);
    router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session } });
  };

  return (
    <Screen bar={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 6 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}>
          <Icon name="back" size={22} color={pal.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <T weight="semibold" numberOfLines={1}>{name || path}</T>
          <T size={11} tone="muted" numberOfLines={1}>{`${ACCESS.find((a) => a.id === options.access)!.label} · ${options.model ?? 'modelo de Claude Code'}${options.effort ? ` · ${options.effort}` : ''}`}</T>
        </View>
        <Button label="Terminal" onPress={terminal} />
        <Button label="Nueva" onPress={() => reset(path)} />
      </View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(x, i) => `${i}-${x.id}`}
          renderItem={({ item }) => <Row item={item} path={path} />}
          contentContainerStyle={{ padding: 10, gap: 8 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={<T tone="muted">{resumes ? 'Se retoma la conversación anterior de este proyecto.' : 'Escribe lo que quieres hacer en este proyecto.'}</T>}
          ListFooterComponent={chat?.busy ? <T size={12} tone="muted">Claude está trabajando…</T> : undefined}
        />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, paddingBottom: Math.max(8, insets.bottom) }}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Mensaje para Claude"
            placeholderTextColor={pal.muted}
            accessibilityLabel="Mensaje para Claude"
            style={{ flex: 1, maxHeight: 130, borderRadius: 16, backgroundColor: pal.surface, color: pal.text, fontFamily: fonts.ui, fontSize: 15, paddingHorizontal: 14, paddingVertical: 10 }}
          />
          {chat?.busy ? <Button label="Detener" onPress={() => stop(path)} /> : <Button label="Enviar" strong onPress={submit} />}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
