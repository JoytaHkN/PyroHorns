import { terminalQueue } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CATALOG, installScript, skillUrl, SOURCES, type CatalogSkill } from '@/data/skill-catalog';
import { estimateTokens } from '@/lib/context';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { parseSkill, READ_TOKENS_PER_SECOND } from '@/lib/skills';
import { useSettings } from '@/store/settings';

const ALL = CATALOG.flatMap((c) => c.skills);

/** Habilidades: instalar en el Taller (Claude Code) o añadir al chat del teléfono. */
export default function Habilidades() {
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const installed = useSettings((s) => s.skills);

  const toWorkshop = (list: CatalogSkill[], label: string) =>
    Alert.alert('Instalar en el Taller', `Se abre la terminal de Debian y descarga ${label} para Claude Code.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Instalar',
        onPress: () => {
          diag('habilidades', 'taller', { cuantas: list.length });
          terminalQueue('debian#habilidades', `${installScript(list)}\r`);
          router.push({ pathname: '/terminal/[kind]', params: { kind: 'debian', session: 'habilidades' } });
        },
      },
    ]);

  const toChat = async (k: CatalogSkill) => {
    if (busy) return;
    setBusy(k.name);
    try {
      const response = await fetch(skillUrl(k));
      if (!response.ok) throw new Error(`GitHub respondió ${response.status}.`);
      const skill = parseSkill(`${k.name}.md`, await response.text());
      const tokens = estimateTokens(skill.body);
      const old = useSettings.getState().skills.find((x) => x.id === skill.id);
      // Entra apagada: las largas harían esperar en cada conversación.
      useSettings.getState().saveSkill({ ...skill, modes: old?.modes ?? [] });
      diag('habilidades', 'chat', { tokens });
      Alert.alert(
        'Añadida al chat',
        `Está apagada. Al encenderla en un modo, el modelo lee ≈ ${tokens.toLocaleString('es-CL')} de 8.000 (unos ${Math.max(1, Math.round(tokens / READ_TOKENS_PER_SECOND))} s más). Está en inglés y pensada para modelos grandes.`,
        [{ text: 'Cerrar', style: 'cancel' }, { text: 'Elegir modos', onPress: () => router.push('/modos') }],
      );
    } catch (e) {
      Alert.alert('No se pudo añadir', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Habilidades" subtitle="Instrucciones expertas para tus modelos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <Glass raised fire style={{ borderRadius: 24, padding: 16, gap: 8 }}>
          <T weight="semibold">{`${ALL.length} habilidades elegidas`}</T>
          <T size={13} tone="muted">En el Taller, Claude Code las usa enteras y solo cuando hacen falta: ahí rinden de verdad. En el chat del teléfono pesan en cada respuesta.</T>
          {Platform.OS === 'android' ? (
            <View style={{ flexDirection: 'row' }}>
              <Pill primary label="Instalar todas en el Taller" icon="down" onPress={() => toWorkshop(ALL, 'todas')} />
            </View>
          ) : null}
        </Glass>
        <Group>
          <Item first icon="spark" title="Mis habilidades del chat" subtitle={installed.length ? `${installed.length} añadidas` : 'Ninguna todavía'} onPress={() => router.push('/modos')} />
        </Group>
        <SectionLabel>Por categoría</SectionLabel>
        {CATALOG.map((c) => (
          <Collapsible key={c.label} title={`${c.emoji} ${c.label}`} detail={`${c.skills.length} habilidades`} open={open === c.label} onToggle={() => setOpen(open === c.label ? null : c.label)}>
            {Platform.OS === 'android' ? (
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Instalar la categoría en el Taller" onPress={() => toWorkshop(c.skills, `«${c.label}»`)} />
              </View>
            ) : null}
            {c.skills.map((k) => (
              <View key={k.name} style={{ gap: 4 }}>
                <T weight="semibold" size={14}>{k.name}</T>
                <T size={13}>{k.what}</T>
                <T size={11} tone="muted">{`${SOURCES[k.source].repo} · ${SOURCES[k.source].license}`}</T>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {Platform.OS === 'android' ? <Chip label="Al Taller" soft onPress={() => toWorkshop([k], `«${k.name}»`)} /> : null}
                  <Chip label={busy === k.name ? 'Bajando…' : installed.some((x) => x.id === k.name) ? '✓ En el chat' : 'Al chat'} soft onPress={() => void toChat(k)} />
                </View>
              </View>
            ))}
          </Collapsible>
        ))}
        <Group>
          <Item first icon="globe" title="Buscar más en skillsagentes.com" subtitle="Revisa su licencia antes de usarlas" onPress={() => void Linking.openURL('https://skillsagentes.com/')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
