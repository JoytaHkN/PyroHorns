/** Bajo el modo elegido: sus habilidades. Tocar una la usa en esta conversación (se descarga sola si falta). */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '@/components/dialog';
import type { ModeId } from '@/data/agents';
import { contextTokens, modelById } from '@/data/models';
import { inCatalog, modeSkills } from '@/data/mode-skills';
import { estimateTokens } from '@/lib/context';
import { errorSummary } from '@/lib/log';
import { installForChat } from '@/lib/skill-fetch';
import { READ_TOKENS_PER_SECOND, skillFits } from '@/lib/skills';
import { useChat } from '@/store/chat';
import { activeModelId, useSettings } from '@/store/settings';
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
  const deep = useSettings((s) => s.deep);
  const short = useSettings((s) => s.shortContext);
  const model = modelById(useSettings(activeModelId));
  const now = contextTokens(model, deep, short);
  const ample = contextTokens(model, deep, false);
  /** Elegir una que no cabe daría error al enviar: se dice antes y se ofrece la memoria amplia. */
  const pick = (id: string, tokens: number) => {
    if (chosen === id || skillFits(tokens, now)) return toggle(id);
    if (!skillFits(tokens, ample)) return Alert.alert('No cabe en este modelo', 'Es demasiado larga para su memoria. Activa Profundo o elige otra.');
    Alert.alert('Pide memoria amplia', 'Con la memoria ligera no queda sitio para conversar.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Usar memoria amplia',
        onPress: () => {
          useSettings.getState().setShortContext(false);
          useSettings.getState().setChatSkill(activeId, id);
        },
      },
    ]);
  };
  const note = (tokens: number) => (skillFits(tokens, now) ? wait(tokens) : skillFits(tokens, ample) ? 'pide memoria amplia' : 'no cabe en este modelo');
  const list = modeSkills(mode);
  /** Las que añadiste desde un archivo: valen en cualquier modo. */
  const own = skills.filter((s) => !inCatalog(s.id));

  return (
    <View style={{ marginLeft: 18, marginBottom: 6, gap: 2 }}>
      <T size={11} tone="muted" style={{ paddingHorizontal: 10 }}>Habilidades de este modo · toca una para usarla en esta conversación</T>
      {list.map((k) => {
        const have = skills.find((s) => s.id === k.name);
        const tokens = have ? estimateTokens(have.body) : Math.ceil(k.chars / 3.2);
        return (
          <Row
            key={k.name}
            on={chosen === k.name}
            label={k.what}
            hint={busy === k.name ? 'Descargando…' : `${k.name} · ${note(tokens)}`}
            onPress={() => {
              if (busy) return;
              if (have || chosen === k.name) return pick(k.name, tokens);
              setBusy(k.name);
              installForChat(k)
                .then((skill) => pick(k.name, estimateTokens(skill.body)))
                .catch((e: unknown) => Alert.alert('No se pudo descargar', e instanceof Error ? e.message : errorSummary(e)))
                .finally(() => setBusy(null));
            }}
          />
        );
      })}
      {own.map((s) => (
        <Row key={s.id} on={chosen === s.id} label={s.name} hint={`tuya · ${note(estimateTokens(s.body))}`} onPress={() => pick(s.id, estimateTokens(s.body))} />
      ))}
    </View>
  );
}
