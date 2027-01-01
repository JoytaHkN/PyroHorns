import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { replaceWarning, roleStatus } from '@/lib/defaults-text';
import { findFileManager } from '@/lib/files-app';
import { useSettings } from '@/store/settings';
import { notesRoleState, openDefaultAppsSettings, requestNotesRole } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';

/** Apps predeterminadas (P28-F5): por categoría, la del teléfono o PyroHorns, con aviso de lo que se reemplaza. */
export default function Defaults() {
  const notesApp = useSettings((s) => s.notesApp);
  const setNotesApp = useSettings((s) => s.setNotesApp);
  const filesApp = useSettings((s) => s.filesApp);
  const setFilesApp = useSettings((s) => s.setFilesApp);
  const [fileManager] = useState(() => findFileManager());
  const agendaApp = useSettings((s) => s.agendaApp);
  const setAgendaApp = useSettings((s) => s.setAgendaApp);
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
      <BackHeader title="Apps predeterminadas" subtitle="Qué app usa PyroHorns para cada cosa" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <T size={13} tone="muted">
          Elige quién se ocupa de cada cosa. Al cambiar, el asistente usa la nueva; nada se borra.
        </T>

        <SectionLabel>Archivos</SectionLabel>
        <Group>
          <Item
            first
            icon="folder"
            title="Gestor de archivos +"
            subtitle={fileManager ? 'Instalado. Se abre desde el explorador de PyroHorns' : 'No está instalado en este teléfono: se usa el explorador de PyroHorns'}
            onPress={() => setFilesApp('gestor')}
            end={filesApp === 'gestor' ? <PlasmaTag>Configurado</PlasmaTag> : undefined}
          />
          <Item icon="spark" title="Explorador de PyroHorns" subtitle="Carpetas que eliges con el selector de Android; leer, copiar y mover" onPress={() => setFilesApp('pyrohorns')} end={filesApp === 'pyrohorns' ? <PlasmaTag>Elegido</PlasmaTag> : undefined} />
        </Group>
        <View style={{ flexDirection: 'row' }}>
          <Button size="sm" hitSlop={8} variant="secondary" onPress={() => router.push('/files')}>
            <Button.Label>Abrir el explorador de PyroHorns</Button.Label>
          </Button>
        </View>

        <SectionLabel>Notas</SectionLabel>
        <Group>
          <Item first icon="chat" title="Del teléfono" subtitle="Lo que ya usas" onPress={() => choose('sistema')} end={notesApp === 'sistema' ? <PlasmaTag>Elegida</PlasmaTag> : undefined} />
          <Item icon="spark" title="PyroHorns" subtitle="Recibe lo que compartas y crea notas cifradas en el teléfono" onPress={() => choose('pyrohorns')} end={notesApp === 'pyrohorns' ? <PlasmaTag>Elegida</PlasmaTag> : undefined} />
        </Group>
        <T size={12} tone="muted">
          {roleStatus(role)}
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button size="sm" hitSlop={8} variant="secondary" onPress={() => openDefaultAppsSettings()}>
            <Button.Label>Aplicaciones predeterminadas del teléfono</Button.Label>
          </Button>
        </View>

        <SectionLabel>Agenda</SectionLabel>
        <Group>
          <Item first icon="calendar" title="Calendario del teléfono" subtitle="El asistente crea y lee tus eventos en el calendario de Android" onPress={() => setAgendaApp('sistema')} end={agendaApp === 'sistema' ? <PlasmaTag>Elegida</PlasmaTag> : undefined} />
          <Item icon="spark" title="PyroHorns" subtitle="Agenda propia, cifrada en el teléfono. El asistente guarda y lee ahí (los eventos del calendario no se tocan)" onPress={() => setAgendaApp('pyrohorns')} end={agendaApp === 'pyrohorns' ? <PlasmaTag>Elegida</PlasmaTag> : undefined} />
        </Group>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button size="sm" hitSlop={8} variant="secondary" onPress={() => router.push('/events')}>
            <Button.Label>Abrir la agenda de PyroHorns</Button.Label>
          </Button>
        </View>

        <SectionLabel>Tareas</SectionLabel>
        <Group>
          <Item first icon="tasks" title="PyroHorns" subtitle="Tus tareas viven en «Notas y tareas», cifradas. El teléfono no trae una app de tareas común." end={<PlasmaTag>En uso</PlasmaTag>} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
