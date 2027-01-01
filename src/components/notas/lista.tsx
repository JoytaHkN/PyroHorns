/** El editor de una nota en forma de lista con casillas (como Keep): pendientes arriba, hechas abajo, y un punto nuevo al dar Intro. */
import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { T } from '@/components/text';
import { settle } from '@/lib/keep';
import { uid } from '@/store/chat';
import type { CheckItem } from '@/types/chat';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

export function ChecklistEditor({ list, onChange }: { list: CheckItem[]; onChange: (list: CheckItem[]) => void }) {
  const pal = usePalette();
  const refs = useRef(new Map<string, ComponentRef<typeof TextInput>>());
  const pending = list.filter((c) => !c.done);
  const finished = list.filter((c) => c.done);
  const set = (id: string, change: Partial<CheckItem>) => onChange(list.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const add = (after?: string) => {
    const created: CheckItem = { id: uid(), text: '', done: false };
    const at = after ? list.findIndex((c) => c.id === after) + 1 : pending.length;
    onChange([...list.slice(0, at), created, ...list.slice(at)]);
    setTimeout(() => refs.current.get(created.id)?.focus(), 60);
  };
  const row = (c: CheckItem) => (
    <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable onPress={() => onChange(settle(list.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x))))} accessibilityRole="checkbox" accessibilityState={{ checked: c.done }} hitSlop={8}>
        <T size={20}>{c.done ? '☑' : '☐'}</T>
      </Pressable>
      <TextInput
        ref={(r) => {
          if (r) refs.current.set(c.id, r);
        }}
        value={c.text}
        onChangeText={(text) => set(c.id, { text })}
        onSubmitEditing={() => add(c.id)}
        blurOnSubmit={false}
        placeholder="Elemento de lista"
        placeholderTextColor={pal.muted}
        accessibilityLabel="Elemento de la lista"
        style={{ flex: 1, color: pal.text, fontFamily: fonts.ui, fontSize: 16, paddingVertical: 6, textDecorationLine: c.done ? 'line-through' : 'none', opacity: c.done ? 0.55 : 1 }}
      />
      <Pressable onPress={() => onChange(list.filter((x) => x.id !== c.id))} accessibilityRole="button" accessibilityLabel="Quitar elemento" hitSlop={8}>
        <T size={14} tone="muted">✕</T>
      </Pressable>
    </View>
  );
  return (
    <View style={{ gap: 4 }}>
      {pending.map(row)}
      <Pressable hitSlop={8} onPress={() => add()} accessibilityRole="button" style={{ paddingVertical: 8 }}>
        <T tone="muted">＋ Elemento de lista</T>
      </Pressable>
      {finished.length ? (
        <View style={{ gap: 4, marginTop: 6 }}>
          <T size={12} tone="muted">{`${finished.length} ${finished.length === 1 ? 'completado' : 'completados'}`}</T>
          {finished.map(row)}
        </View>
      ) : null}
    </View>
  );
}
