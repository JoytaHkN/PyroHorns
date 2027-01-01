import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useToast } from 'heroui-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MODES } from '@/data/agents';
import { MODE_PROMPTS } from '@/data/mode-prompts';
import { pickDocuments } from '@/lib/pick';
import { estimateTokens } from '@/lib/context';
import { SHORT_CONTEXT } from '@/data/models';
import { READ_TOKENS_PER_SECOND, parseSkill, skillFits } from '@/lib/skills';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import type { ModeId } from '@/data/agents';

function ModeCard({ id, label }: { id: ModeId; label: string }) {
  const pal = usePalette();
  const custom = useSettings((s) => s.modePrompts[id]);
  const setModePrompt = useSettings((s) => s.setModePrompt);
  const [text, setText] = useState(custom ?? MODE_PROMPTS[id]);
  // Se guarda al salir del cuadro: guardar en cada tecla volvería a leer la instrucción en el modelo una y otra vez.
  const save = () => setModePrompt(id, text.trim() === MODE_PROMPTS[id] ? null : text.trim());
  return (
    <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T weight="semibold">{label}</T>
        {custom !== undefined ? (
          <Pressable
            onPress={() => {
              setModePrompt(id, null);
              setText(MODE_PROMPTS[id]);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Volver a la instrucción original de ${label}`}
            hitSlop={8}
          >
            <T size={13} tone="muted">
              Volver a la original
            </T>
          </Pressable>
        ) : null}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={save}
        onEndEditing={save}
        multiline
        maxLength={600}
        placeholder="Sin instrucción propia"
        placeholderTextColor={pal.muted}
        accessibilityLabel={`Instrucción del modo ${label}`}
        style={{ color: pal.text, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' }}
      />
    </Glass>
  );
}

/** Lo que pesa una habilidad: cuánto del contexto ocupa y cuánto retrasa la primera respuesta. */
function weight(body: string): string {
  const tokens = estimateTokens(body);
  const seconds = Math.max(1, Math.round(tokens / READ_TOKENS_PER_SECOND));
  const base = `≈ ${tokens.toLocaleString('es-CL')} tokens · unos ${seconds} s más en la primera respuesta`;
  if (skillFits(tokens, SHORT_CONTEXT)) return base;
  return skillFits(tokens, SHORT_CONTEXT * 2) ? `${base} · pide memoria amplia` : `${base} · demasiado larga para la memoria normal: activa Profundo`;
}

/** Habilidades `SKILL.md`: se añaden desde archivos y se encienden en los modos que quieras. */
function Skills() {
  const pal = usePalette();
  const { toast } = useToast();
  const skills = useSettings((s) => s.skills);
  const add = async () => {
    for (const file of await pickDocuments({ multiple: true })) {
      try {
        if (!/\.md$/i.test(file.name) || file.size > 2_000_000) throw new Error('Elige un SKILL.md.');
        const skill = parseSkill(file.name, await new File(file.uri).text());
        const old = useSettings.getState().skills.find((s) => s.id === skill.id);
        // Recién añadida queda encendida en todos los modos; se apaga donde no la quieras.
        useSettings.getState().saveSkill({ ...skill, modes: old?.modes ?? MODES.map((m) => m.id) });
      } catch (e) {
        toast.show({ variant: 'danger', label: file.name, description: e instanceof Error ? e.message : 'No se pudo leer.' });
      }
    }
  };
  return (
    <>
      <SectionLabel>Habilidades (SKILL.md)</SectionLabel>
      <T size={12} tone="muted">Se usan enteras. Quedan encendidas en todos los modos; toca para apagarlas donde no las quieras. Para usar una solo en una conversación, tócala debajo del modo en el chat. Los guiones que mencione no se ejecutan solos: solo se leen sus instrucciones.</T>
      <Group>
        <Item first icon="plus" title="Añadir archivos SKILL.md" onPress={() => void add()} />
        <Item icon="spark" title="Catálogo por categorías" onPress={() => router.push('/habilidades')} />
      </Group>
      {skills.map((skill) => (
        <Glass key={skill.id} style={{ borderRadius: 18, padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <T weight="semibold">{skill.name}</T>
              {skill.description ? <T size={12} tone="muted">{skill.description}</T> : null}
              <T size={11} tone="muted">{weight(skill.body)}</T>
            </View>
            <Pressable onPress={() => Alert.alert('¿Quitar habilidad?', `Se quita «${skill.name}» del chat.`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => useSettings.getState().removeSkill(skill.id) }])} accessibilityRole="button" accessibilityLabel={`Quitar ${skill.name}`} hitSlop={8}>
              <T size={13} tone="muted">Quitar</T>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {MODES.map((m) => {
              const on = skill.modes.includes(m.id);
              return (
                <Pressable
                  key={m.id}
                  onPress={() => useSettings.getState().saveSkill({ ...skill, modes: on ? skill.modes.filter((x) => x !== m.id) : [...skill.modes, m.id] })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? pal.ink : pal.line, backgroundColor: on ? pal.surface2 : 'transparent', paddingHorizontal: 10, paddingVertical: 6 }}
                >
                  <T size={12} weight={on ? 'semibold' : 'regular'}>{m.label}</T>
                </Pressable>
              );
            })}
          </View>
        </Glass>
      ))}
    </>
  );
}

/** Qué se le pide al modelo en cada modo; el cambio vale desde el siguiente mensaje. */
export default function Modos() {
  return (
    <Screen keyboard>
      <BackHeader title="Modos y habilidades" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <T size={12} tone="muted">
          Las instrucciones cortas funcionan mejor y no frenan las respuestas.
        </T>
        <Skills />
        <SectionLabel>Instrucciones</SectionLabel>
        {MODES.map((m) => (
          <ModeCard key={m.id} id={m.id} label={m.label} />
        ))}
      </ScrollView>
    </Screen>
  );
}
