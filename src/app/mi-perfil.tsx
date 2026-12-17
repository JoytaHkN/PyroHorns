import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Switch } from 'heroui-native';
import { Chips } from '@/components/chips';
import { Group, Item, SectionLabel } from '@/components/list';
import { ProfileSettings } from '@/components/profile-settings';
import { BackHeader, Screen } from '@/components/screen';
import { weeklyReport } from '@/lib/learning';
import { useAppLock, type LockAfter } from '@/store/app-lock';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

const LOCK_OPTIONS: { id: string; label: string; after?: LockAfter }[] = [
  { id: 'no', label: 'Desactivada' },
  { id: 'inicio', label: 'Solo al abrir', after: 'inicio' },
  { id: '15', label: 'Tras 15 min', after: 15 },
  { id: '5', label: 'Tras 5 min', after: 5 },
  { id: '1', label: 'Tras 1 min', after: 1 },
];

export default function MiPerfil() {
  const conversations = useChat((s) => s.conversations);
  const learned = useChat((s) => s.learned);
  const report = useMemo(() => weeklyReport(conversations, Date.now()), [conversations]);
  const voiceReply = useSettings((s) => s.voiceReply);
  const setVoiceReply = useSettings((s) => s.setVoiceReply);
  const { enabled, after, set } = useAppLock();

  return (
    <Screen tabs>
      <BackHeader title="Mi perfil" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <SectionLabel>Mi información</SectionLabel>
        <ProfileSettings />

        <SectionLabel>Memoria del asistente</SectionLabel>
        <Group>
          <Item
            first
            icon="spark"
            title="Órdenes esta semana"
            subtitle={`${report.now.orders} órdenes · ${report.now.okPct} % entendidas a la primera`}
          />
          <Item
            icon="chat"
            title="Formas de decir aprendidas"
            subtitle={`${learned.length} expresión${learned.length !== 1 ? 'es' : ''} guardada${learned.length !== 1 ? 's' : ''}`}
          />
          <Item icon="note" title="Ver informe completo y reentrenar" onPress={() => router.push('/aprendizaje')} />
        </Group>

        <SectionLabel>Mis preferencias</SectionLabel>
        <Group>
          <Item
            first
            icon="sliders"
            title="Responder en voz alta"
            subtitle="Si envías algo dictado, el asistente contesta también en voz"
            onPress={() => setVoiceReply(!voiceReply)}
            end={<Switch isSelected={voiceReply} onSelectedChange={setVoiceReply} />}
          />
          <Item icon="lock" title="Huella para entrar" subtitle="«Solo al abrir»: mirar otra app no la bloquea.">
            <View style={{ marginTop: 10 }}>
              <Chips
                values={LOCK_OPTIONS}
                value={enabled ? String(after) : 'no'}
                onPick={(id) => {
                  const picked = LOCK_OPTIONS.find((o) => o.id === id)!.after;
                  set(picked === undefined ? { enabled: false } : { enabled: true, after: picked });
                }}
              />
            </View>
          </Item>
          <Item icon="lock" title="Inicio de sesión" subtitle="GitHub, Claude, ChatGPT, nubes y llaves" onPress={() => router.push('/inicio-sesion')} />
          <Item icon="cloud" title="Agente en la nube" subtitle="Claves y modelos de proveedores" onPress={() => router.push('/cloud')} />
          <Item icon="gear" title="Ajustes del sistema" subtitle="Voz, apariencia, automatización y más" onPress={() => router.push('/settings')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
