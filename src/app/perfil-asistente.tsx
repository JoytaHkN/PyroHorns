import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item } from '@/components/list';
import { Chip } from '@/components/premium';
import { fieldsOf } from '@/data/profile';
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
  const profile = useChat((s) => s.profile);
  const [editar, setEditar] = useState(false);
  const datos = fieldsOf('contexto').map((f) => ({ f, text: profile.find((p) => p.field === f.key)?.text ?? '' })).filter((d) => d.text);
  const notas = profile.filter((p) => !p.field && p.share !== false).length;
  return (
    <Screen keyboard>
      <BackHeader title="Lo que el asistente sabe de mí" subtitle="Todo queda en tu teléfono, cifrado y sin nube" />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 32, gap: 10 }} keyboardShouldPersistTaps="handled">
        {/* P097: arriba, el resumen de lo que sabe; el formulario se abre desde «Editar mis datos». */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>EL ASISTENTE SABE</T>
          {datos.length || notas ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {datos.map((d) => <Chip key={d.f.key} label={`${d.f.label}: ${d.text}`} onPress={() => setEditar(true)} />)}
              {notas ? <Chip label={`📝 ${notas} ${notas === 1 ? 'nota' : 'notas'}`} onPress={() => setEditar(true)} /> : null}
            </View>
          ) : (
            <T size={12} tone="muted">Todavía nada: cuéntale lo que quieras en «Editar mis datos».</T>
          )}
          <T size={11} tone="muted">Lo lee en cada respuesta y no guarda nada que no escribas tú. Puedes borrar cualquier dato o dejar de compartir una nota. Tu nombre y demás datos personales están en «Mi identidad».</T>
        </Glass>
        <Collapsible title="Editar mis datos y mis notas" detail="Idiomas, ocupación, estudios, intereses y notas libres" open={editar} onToggle={() => setEditar(!editar)}>
          <View style={{ padding: 12 }}>
            <ContextForm />
          </View>
        </Collapsible>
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
