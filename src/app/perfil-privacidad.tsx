import { Switch, useToast } from 'heroui-native';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { AppLockItem } from '@/components/app-lock-item';
import { BackupPasswordItem } from '@/components/backup-password';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { deletePhotoFile } from '@/components/profile-fields';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import type { ProfileScope } from '@/data/profile';
import { profileContextForModel } from '@/lib/engine';
import { countsOf } from '@/lib/profile-summary';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

const NAMES: Record<ProfileScope, string> = { identidad: 'Mi identidad', contexto: 'Lo que el asistente sabe de mí' };

/**
 * «Privacidad de mi información»: qué guarda la app de ti, qué puede usar el asistente y cómo borrarlo. No es `/privacidad`
 * (esa revisa las apps instaladas y los APK).
 */
export default function PerfilPrivacidadScreen() {
  const profile = useChat((s) => s.profile);
  const use = useSettings((s) => s.profileUse);
  const prefs = useSettings((s) => s.prefs);
  const setUse = useSettings((s) => s.setProfileUse);
  const removeAll = useChat((s) => s.removeAll);
  const { toast } = useToast();
  const id = countsOf(profile, 'identidad');
  const ctx = countsOf(profile, 'contexto');
  // Lo mismo que lleva la instrucción del modelo: no se reconstruye aparte.
  const sent = useMemo(() => profileContextForModel(), [profile, use, prefs]); // eslint-disable-line react-hooks/exhaustive-deps

  const erase = (scope: ProfileScope | 'todo') => {
    const label = scope === 'todo' ? 'todo tu perfil' : `«${NAMES[scope]}»`;
    Alert.alert(`Borrar ${label}`, 'Se borra de este teléfono y no se puede recuperar. Las conversaciones no se tocan.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          const { clearProfile } = useChat.getState();
          if (scope !== 'contexto') {
            clearProfile('identidad');
            deletePhotoFile();
          }
          if (scope !== 'identidad') clearProfile('contexto');
        },
      },
    ]);
  };

  return (
    <Screen>
      <BackHeader title="Privacidad de mi información" subtitle="Qué guarda la app de ti y qué puede usar el asistente" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <SectionLabel>Qué puede usar el asistente</SectionLabel>
        <Group>
          <Item
            first
            icon="spark"
            title="Mi identidad"
            subtitle="Nombre, apodo, ciudad y demás datos. Con esto apagado, el asistente no los recibe."
            onPress={() => setUse('identidad', !use.identidad)}
            end={<Switch isSelected={use.identidad} onSelectedChange={(on) => setUse('identidad', on)} />}
          />
          <Item
            icon="chat"
            title="Lo que el asistente sabe de mí"
            subtitle="Datos de contexto y notas (cada nota se puede dejar fuera por separado)."
            onPress={() => setUse('contexto', !use.contexto)}
            end={<Switch isSelected={use.contexto} onSelectedChange={(on) => setUse('contexto', on)} />}
          />
          <Item icon="lock" title="Correo, teléfono, dirección y código postal" subtitle="Nunca llegan al modelo, estén los interruptores como estén: si los preguntas, contesta la app." />
        </Group>

        <SectionLabel>Lo que recibe el modelo ahora</SectionLabel>
        <Glass raised style={{ borderRadius: 26, padding: 16, gap: 8 }}>
          <T size={12} tone="muted">Es el mismo texto que se le entrega en cada respuesta, tal cual.</T>
          <T size={13} selectable>{sent.profile || 'No recibe nada de tu perfil.'}</T>
          {sent.preferences ? <T size={13} selectable>{sent.preferences}</T> : null}
          {sent.hidden ? <T size={11} tone="muted">Tu correo, teléfono y dirección se guardan en la app y no se le envían.</T> : null}
        </Glass>

        <SectionLabel>Cómo se guarda</SectionLabel>
        <Group>
          <Item first icon="lock" title="Datos y notas" subtitle={`Cifrados en este teléfono y sin nube. Ahora hay ${id.data + ctx.data} datos y ${ctx.notes} notas.`} />
          <Item icon="image" title="Foto de perfil" subtitle={`${id.photo ? 'Guardada' : 'Sin foto'} · va en la carpeta de la app, como archivo aparte (no cifrado a nivel de archivo).`} />
        </Group>

        <SectionLabel>Protección</SectionLabel>
        <Group>
          <AppLockItem />
          <BackupPasswordItem />
        </Group>

        <SectionLabel>Borrar</SectionLabel>
        <Group>
          <Item first icon="trash" title="Borrar mi identidad" subtitle="Datos personales y foto" onPress={() => erase('identidad')} />
          <Item icon="trash" title="Borrar lo que el asistente sabe de mí" subtitle="Datos de contexto y notas libres" onPress={() => erase('contexto')} />
          <Item icon="trash" title="Borrar todo mi perfil" subtitle="Los dos apartados" onPress={() => erase('todo')} />
          <Item
            icon="trash"
            title="Borrar todas las conversaciones"
            subtitle="Solo en este dispositivo"
            onPress={() =>
              Alert.alert('¿Borrar todas las conversaciones?', 'Se pierden todas las conversaciones de este dispositivo. No se puede deshacer.', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Borrar', style: 'destructive', onPress: () => { removeAll(); toast.show({ variant: 'success', label: 'Conversaciones borradas' }); } },
              ])
            }
          />
        </Group>
        <View />
      </ScrollView>
    </Screen>
  );
}
