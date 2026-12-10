/** Bajo el modo elegido: sus habilidades. Tocar una la usa en esta conversación (se descarga sola si falta). */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '@/components/dialog';
import type { ModeId } from '@/data/agents';
import { inCatalog, modeSkills } from '@/data/mode-skills';
import { estimateTokens } from '@/lib/context';
import { errorSummary } from '@/lib/log';
import { installForChat } from '@/lib/skill-fetch';
import { READ_TOKENS_PER_SECOND } from '@/lib/skills';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { T } from './text';

const wait = (tokens: number) => `unos ${Math.max(1, Math.round(tokens / READ_TOKENS_PER_SECOND))} s más al empezar`;

function Row({ on, label, hint, onPress }: { on: boolean; label: string; hint: string; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${label}. ${hint}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: on ? 'rgba(255,106,26,0.18)' : pressed ? pal.surface2 : 'transparent' })}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 2, borderColor: pal.ink, backgroundColor: on ? pal.ink : 'transparent' }} />
      <View style={{ flex: 1, gap: 1 }}>
        <T size={13} weight={on ? 'semibold' : 'medium'}>{label}</T>
        <T size={11} tone="muted">{hint}</T>
      </View>
      {on ? <T size={14}>✓</T> : null}
    </Pressable>
  );
}

export function ModeSkills({ mode }: { mode: ModeId }) {
  const activeId = useChat((s) => s.activeId) ?? '';
  const chosen = useSettings((s) => s.chatSkills[activeId]);
  const skills = useSettings((s) => s.skills);
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = (id: string) => useSettings.getState().setChatSkill(activeId, chosen === id ? null : id);
  const list = modeSkills(mode);
  /** Las que añadiste desde un archivo: valen en cualquier modo. */
  const own = skills.filter((s) => !inCatalog(s.id));

  return (
    <View style={{ marginLeft: 18, marginBottom: 6, gap: 2 }}>
      <T size={11} tone="muted" style={{ paddingHorizontal: 10 }}>Habilidades de este modo · toca una para usarla en esta conversación</T>
      {list.map((k) => {
        const have = skills.find((s) => s.id === k.name);
        return (
          <Row
            key={k.name}
            on={chosen === k.name}
            label={k.what}
            hint={busy === k.name ? 'Descargando…' : `${k.name} · ${wait(have ? estimateTokens(have.body) : Math.ceil(k.chars / 3.2))}`}
            onPress={() => {
              if (busy) return;
              if (chosen === k.name || have) return toggle(k.name);
              setBusy(k.name);
              installForChat(k)
                .then(() => useSettings.getState().setChatSkill(activeId, k.name))
                .catch((e: unknown) => Alert.alert('No se pudo descargar', e instanceof Error ? e.message : errorSummary(e)))
                .finally(() => setBusy(null));
            }}
          />
        );
      })}
      {own.map((s) => (
        <Row key={s.id} on={chosen === s.id} label={s.name} hint={`tuya · ${wait(estimateTokens(s.body))}`} onPress={() => toggle(s.id)} />
      ))}
    </View>
  );
}
