/** Ajustes del escritorio: los demás son de piezas de Android (voz, alarmas, permisos, orbe). */
import { router } from 'expo-router';
import { Switch } from 'heroui-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, View } from 'react-native';
import { APP_BUILD } from '@/lib/app-build';
import { useSettings } from '@/store/settings';
import { THEMES } from '@/theme/tokens';
import { usePalette, useTheme } from '@/theme/use-palette';
import { Group, Item, SectionLabel } from './list';
import { BackHeader, Screen } from './screen';
import { T } from './text';

export function DesktopSettings() {
  const pal = usePalette();
  const theme = useTheme();
  const scheme = useSettings((s) => s.scheme);
  const { toggleScheme, setThemeId } = useSettings.getState();
  return (
    <Screen>
      <BackHeader title="Ajustes" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        <SectionLabel>Apariencia</SectionLabel>
        <Group>
          <Item first icon={scheme === 'dark' ? 'moon' : 'sun'} title="Tema oscuro" onPress={toggleScheme} end={<Switch isSelected={scheme === 'dark'} onSelectedChange={toggleScheme} />} />
          <Item icon="palette" title="Color del tema" subtitle={theme.label}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
              {THEMES.map((p) => (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Tema ${p.label}`} onPress={() => setThemeId(p.id)} style={{ alignItems: 'center', gap: 3 }}>
                  <View style={{ padding: 2, borderRadius: 999, borderWidth: 2, borderColor: p.id === theme.id ? pal.ink : 'transparent' }}>
                    <LinearGradient colors={p.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 34, height: 34, borderRadius: 17 }} />
                  </View>
                  <T size={9} tone="muted">{p.label}</T>
                </Pressable>
              ))}
            </View>
          </Item>
        </Group>
        <SectionLabel>Asistente</SectionLabel>
        <Group>
          <Item first icon="spark" title="Modos y habilidades" onPress={() => router.push('/modos')} />
          <Item icon="chip" title="Modelos de este computador" onPress={() => router.push('/mi-pc')} />
          <Item icon="spark" title="OpenCode en este computador" subtitle="Instalar, llave y presupuesto de Go" onPress={() => router.push('/opencode-pc')} />
          <Item icon="spark" title="Agentes en este computador" subtitle="Claude Code y Codex (Linux y macOS)" onPress={() => router.push('/agentes-pc')} />
        </Group>
        <T size={11} tone="muted">{`PyroHorns de escritorio · ${APP_BUILD}`}</T>
      </ScrollView>
    </Screen>
  );
}
