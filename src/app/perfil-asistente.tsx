import { ProfileSettings } from '@/components/profile-settings';
import { BackHeader, Screen } from '@/components/screen';
import { ScrollView } from 'react-native';

/** Pantalla independiente: «Lo que el asistente sabe de ti». */
export default function PerfilAsistenteScreen() {
  return (
    <Screen>
      <BackHeader title="Lo que el asistente sabe de ti" subtitle="Todo queda en tu teléfono, cifrado y sin nube" />
      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <ProfileSettings />
      </ScrollView>
    </Screen>
  );
}
