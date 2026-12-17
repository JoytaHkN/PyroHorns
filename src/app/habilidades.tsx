import { linuxState } from '@pyrohorns/llama/src/terminal';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass, useGlass } from '@/components/glass';
import { Collapsible, Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CATALOG, installScript, SOURCES, type CatalogSkill } from '@/data/skill-catalog';
import { estimateTokens } from '@/lib/context';
import { diag } from '@/lib/diag-log';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { installForChat } from '@/lib/skill-fetch';
import { READ_TOKENS_PER_SECOND } from '@/lib/skills';
import { useSettings } from '@/store/settings';

const ALL = CATALOG.flatMap((c) => c.skills);

/** Habilidades: instalar en el Taller (Claude Code) o añadir al chat del teléfono. */
export default function Habilidades() {
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const installed = useSettings((s) => s.skills);
  const look = useGlass();

  /** Se instala aquí mismo y se dice cómo fue: antes se dejaba escrito en una terminal y a veces no llegaba a ejecutarse. */
  const install = async (list: CatalogSkill[], label: string) => {
    if (!linuxState('debian').installed) return Alert.alert('Falta Debian', 'Instálalo primero en Menú → Terminal (se hace una sola vez).');
    if (installing) return Alert.alert('Espera un momento', 'Ya hay una instalación en curso.');
    setInstalling(true);
    diag('habilidades', 'taller', { cuantas: list.length });
    try {
      const { code, output } = await runJob(installScript(list), false, `Instalando ${label}…`);
      diag('habilidades', 'taller_fin', { codigo: code });
      if (code === 0) Alert.alert('Instalada en el Taller', `${label}: lista para Claude Code.`);
      else Alert.alert('No se pudo instalar', output.split('\n').filter(Boolean).slice(-6).join('\n') || `Código ${code}.`);
    } catch (e) {
      Alert.alert('No se pudo instalar', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setInstalling(false);
    }
  };
  const toWorkshop = (list: CatalogSkill[], label: string) =>
    Alert.alert('Instalar en el Taller', `Descarga ${label} para Claude Code.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Instalar', onPress: () => void install(list, label) },
    ]);

  const toChat = async (k: CatalogSkill) => {
    if (busy) return;
    setBusy(k.name);
    try {
      const skill = await installForChat(k);
      const tokens = estimateTokens(skill.body);
      Alert.alert(
        'Añadida al chat',
        `Elígela en el chat: botón de modo → debajo del modo. El modelo lee ≈ ${tokens.toLocaleString('es-CL')} tokens (unos ${Math.max(1, Math.round(tokens / READ_TOKENS_PER_SECOND))} s más). Está en inglés y pensada para modelos grandes.`,
        [{ text: 'Cerrar', style: 'cancel' }, { text: 'Encender siempre en un modo', onPress: () => router.push('/modos') }],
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
              <View key={k.name} style={{ gap: 6, borderRadius: 16, borderWidth: 1, borderColor: look.border, backgroundColor: look.chip, padding: 12 }}>
                <T weight="semibold" size={14}>{k.what}</T>
                <T size={11} tone="muted">{`${k.name} · ${SOURCES[k.source].license}`}</T>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pill small primary={!installed.some((x) => x.id === k.name)} label={busy === k.name ? 'Bajando…' : installed.some((x) => x.id === k.name) ? '✓ En el chat' : 'Al chat'} onPress={() => void toChat(k)} />
                  {Platform.OS === 'android' ? <Pill small label="Al Taller" onPress={() => toWorkshop([k], `«${k.name}»`)} /> : null}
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
