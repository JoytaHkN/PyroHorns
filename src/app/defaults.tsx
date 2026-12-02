import { Button } from 'heroui-native';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { replaceWarning, roleStatus } from '@/lib/defaults-text';
import { useSettings } from '@/store/settings';
import { notesRoleState, openDefaultAppsSettings, requestNotesRole } from '@pyrohorns/llama';

/** Apps predeterminadas (P28-F5): por categoría, la del teléfono o PyroHorns, con aviso de lo que se reemplaza. */
export default function Defaults() {
  const notesApp = useSettings((s) => s.notesApp);
  const setNotesApp = useSettings((s) => s.setNotesApp);
  const [role, setRole] = useState(() => notesRoleState());

  const choose = (app: 'pyrohorns' | 'sistema') => {
    if (app === 'sistema') {
      setNotesApp('sistema');
      return;
    }
    Alert.alert('¿Usar PyroHorns para las notas?', replaceWarning(role), [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: role === 'available' ? 'Pedir a Android' : 'Abrir ajustes del teléfono',
        onPress: () => {
          setNotesApp('pyrohorns');
          if (role === 'available') requestNotesRole();
          else openDefaultAppsSettings();
          setTimeout(() => setRole(notesRoleState()), 1500);
        },
      },
      { text: 'Solo marcarlo', onPress: () => setNotesApp('pyrohorns') },
    ]);
  };

  return (
    <Screen>
      <BackHeader title="Apps predeterminadas" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <T size={13} tone="muted">
          Elige quién se ocupa de cada cosa. Antes de cambiar algo te aviso qué se reemplaza; nada se borra.
        </T>

        <SectionLabel>Notas</SectionLabel>
        <Group>
          <Item first icon="chat" title="Del teléfono" subtitle="Lo que ya usas" onPress={() => choose('sistema')} end={notesApp === 'sistema' ? <PlasmaTag>Elegida</PlasmaTag> : undefined} />
          <Item icon="spark" title="PyroHorns" subtitle="Recibe lo que compartas y crea notas cifradas en el teléfono" onPress={() => choose('pyrohorns')} end={notesApp === 'pyrohorns' ? <PlasmaTag>Elegida</PlasmaTag> : undefined} />
        </Group>
        <T size={12} tone="muted">
          {roleStatus(role)}
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button size="sm" variant="secondary" onPress={() => openDefaultAppsSettings()}>
            <Button.Label>Aplicaciones predeterminadas del teléfono</Button.Label>
          </Button>
        </View>

        <SectionLabel>Agenda</SectionLabel>
        <Group>
          <Item first icon="tasks" title="Calendario del teléfono" subtitle="Aquí se crean y se leen tus eventos. La agenda propia de PyroHorns llegará más adelante." end={<PlasmaTag>En uso</PlasmaTag>} />
        </Group>

        <SectionLabel>Tareas</SectionLabel>
        <Group>
          <Item first icon="tasks" title="PyroHorns" subtitle="Tus tareas viven en «Notas y tareas», cifradas. El teléfono no trae una app de tareas común." end={<PlasmaTag>En uso</PlasmaTag>} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
