import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView } from 'react-native';
import { Glass } from '@/components/glass';
import { Group, Item } from '@/components/list';
import { ContextForm } from '@/components/profile-fields';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { weeklyReport } from '@/lib/learning';
import { useChat } from '@/store/chat';

/** «Lo que el asistente sabe de mí»: el contexto que el asistente lee en cada respuesta (datos de contexto, notas y lo que ha aprendido). */
export default function PerfilAsistenteScreen() {
  const conversations = useChat((s) => s.conversations);
  const learned = useChat((s) => s.learned);
  const report = useMemo(() => weeklyReport(conversations, Date.now()), [conversations]);
  return (
    <Screen keyboard>
      <BackHeader title="Lo que el asistente sabe de mí" subtitle="Todo queda en tu teléfono, cifrado y sin nube" />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 32, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 26, padding: 16 }}>
          <ContextForm />
        </Glass>
        <T size={11} tone="muted">
          El asistente lo lee en cada respuesta y no guarda nada que no escribas tú. Puedes borrar cualquier dato o dejar de compartir una nota. Tu nombre y demás datos
          personales están en «Mi identidad».
        </T>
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
      </ScrollView>
    </Screen>
  );
}
