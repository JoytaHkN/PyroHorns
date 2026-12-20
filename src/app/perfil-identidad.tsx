import { ScrollView } from 'react-native';
import { Glass } from '@/components/glass';
import { IdentityForm } from '@/components/profile-fields';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';

/** «Mi identidad»: quién eres. Solo lo que te identifica; lo que el asistente usa como contexto está en su propio apartado. */
export default function PerfilIdentidadScreen() {
  return (
    <Screen keyboard>
      <BackHeader title="Mi identidad" subtitle="Nombre, apodo, foto y datos personales" />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 32, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Glass raised style={{ borderRadius: 26, padding: 16 }}>
          <IdentityForm />
        </Glass>
        <T size={11} tone="muted">
          Todo es opcional y se guarda cifrado en este teléfono. Qué parte de esto puede usar el asistente lo decides en «Privacidad de mi información».
        </T>
      </ScrollView>
    </Screen>
  );
}
