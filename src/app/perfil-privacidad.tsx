import { useToast } from 'heroui-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppLockItem } from '@/components/app-lock-item';
import { BackupPasswordItem } from '@/components/backup-password';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible, Group, Item } from '@/components/list';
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

  const [verGuarda, setVerGuarda] = useState(false);
  const [verProteccion, setVerProteccion] = useState(false);
  const [verBorrar, setVerBorrar] = useState(false);
  const estado = (on: boolean) => (
    <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: on ? '#3ddc97' : 'rgba(255,255,255,.25)' }}>
      <T size={11} maxScale={1.3} style={on ? { color: '#3ddc97' } : undefined}>{on ? '● Lo recibe' : '○ No lo recibe'}</T>
    </View>
  );

  return (
    <Screen>
      <BackHeader title="Privacidad de mi información" subtitle="Qué guarda la app de ti y qué usa el asistente" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        {/* P097: manda la respuesta a «¿qué recibe el modelo?». */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 8 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>LO QUE RECIBE EL MODELO AHORA</T>
          <T size={13} selectable>{sent.profile || 'No recibe nada de tu perfil.'}</T>
          {sent.preferences ? <T size={13} selectable>{sent.preferences}</T> : null}
          <T size={11} tone="muted">Es el mismo texto que se le entrega en cada respuesta, tal cual.</T>
          <T size={11} tone="muted">🔒 Tu correo, teléfono, dirección y código postal nunca llegan al modelo, estén los interruptores como estén: si los preguntas, contesta la app.</T>
        </Glass>

        <Group>
          <Item
            first
            icon="spark"
            title="Mi identidad"
            subtitle="Nombre, apodo, ciudad y demás datos. Con esto apagado, el asistente no los recibe."
            onPress={() => setUse('identidad', !use.identidad)}
            end={estado(use.identidad)}
          />
          <Item
            icon="chat"
            title="Lo que el asistente sabe de mí"
            subtitle="Datos de contexto y notas (cada nota se puede dejar fuera por separado)."
            onPress={() => setUse('contexto', !use.contexto)}
            end={estado(use.contexto)}
          />
        </Group>

        <Collapsible title="Cómo se guarda" detail="Cifrado en este teléfono y sin nube" open={verGuarda} onToggle={() => setVerGuarda(!verGuarda)}>
          <Group>
            <Item first icon="lock" title="Datos y notas" subtitle={`Cifrados en este teléfono y sin nube. Ahora hay ${id.data + ctx.data} datos y ${ctx.notes} notas.`} />
            <Item icon="image" title="Foto de perfil" subtitle={`${id.photo ? 'Guardada' : 'Sin foto'} · va en la carpeta de la app, como archivo aparte (no cifrado a nivel de archivo).`} />
          </Group>
        </Collapsible>

        <Collapsible title="Protección" detail="Bloqueo de la app y contraseña de copia" open={verProteccion} onToggle={() => setVerProteccion(!verProteccion)}>
          <Group>
            <AppLockItem />
            <BackupPasswordItem />
          </Group>
        </Collapsible>

        <Collapsible title="🗑 Borrar…" detail="Identidad, contexto, todo el perfil o las conversaciones" open={verBorrar} onToggle={() => setVerBorrar(!verBorrar)}>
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
        </Collapsible>
      </ScrollView>
    </Screen>
  );
}
