/** «Mi perfil»: centro de identidad, personalización, privacidad y configuración del sistema. */
import { router } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { IconTile } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { PHOTO } from '@/components/profile-fields';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { countsOf, summaryOf } from '@/lib/profile-summary';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

export default function MiPerfil() {
  const profile = useChat((s) => s.profile);
  const prefs = useSettings((s) => s.prefs);
  const use = useSettings((s) => s.profileUse);
  const sum = summaryOf(profile, prefs, use);
  const hasPhoto = countsOf(profile, 'identidad').photo;

  return (
    <Screen tabs>
      <BackHeader title="Perfil" subtitle="Tu identidad, preferencias y configuracion del sistema" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        {/* Cabecera de identidad */}
        <Glass raised style={{ borderRadius: 26, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {hasPhoto ? <Image source={{ uri: PHOTO().uri }} style={{ width: 56, height: 56, borderRadius: 28 }} accessibilityLabel="Tu foto" /> : <IconTile name="spark" />}
          <View style={{ flex: 1, gap: 2 }}>
            <T weight="semibold" size={18} numberOfLines={1}>{sum.who}</T>
            <T size={13} tone="muted">{sum.identity}</T>
          </View>
        </Glass>

        {/* Identidad */}
        <SectionLabel>Identidad</SectionLabel>
        <Group>
          <Item first icon="spark" title="Mi identidad" subtitle="Nombre, apodo, foto y datos personales" onPress={() => router.push('/perfil-identidad')} />
          <Item icon="chat" title="Lo que el asistente sabe de mi" subtitle="Contexto y notas para personalizar" onPress={() => router.push('/perfil-asistente')} />
          <Item icon="sliders" title="Preferencias" subtitle="Idioma, estilo y detalle de las respuestas" onPress={() => router.push('/perfil-preferencias')} />
        </Group>

        {/* Apariencia */}
        <SectionLabel>Apariencia</SectionLabel>
        <Group>
          <Item first icon="palette" title="Tema y colores" subtitle="Tema, color, iconos y tamano de letra" onPress={() => router.push({ pathname: '/settings', params: { section: 'aspecto' } })} />
        </Group>

        {/* Voz y asistente */}
        <SectionLabel>Voz y asistente</SectionLabel>
        <Group>
          <Item first icon="mic" title="Voz" subtitle="Dictado, voz alta, palabra de activacion" onPress={() => router.push({ pathname: '/settings', params: { section: 'voz' } })} />
          <Item icon="wave" title="Asistente del telefono" subtitle="Reemplazo de Celia, rutinas, alarmas" onPress={() => router.push({ pathname: '/settings', params: { section: 'voz' } })} />
        </Group>

        {/* Privacidad y datos */}
        <SectionLabel>Privacidad y datos</SectionLabel>
        <Group>
          <Item first icon="lock" title="Privacidad" subtitle="Que guarda y que usa el asistente" onPress={() => router.push('/perfil-privacidad')} />
          <Item icon="lock" title="VPN" subtitle="WireGuard: solo PyroHorns, todo el telefono o por app" onPress={() => router.push('/vpn')} />
          <Item icon="trash" title="Borrar mis datos" subtitle="Conversaciones, notas, archivos personales" onPress={() => router.push('/borrar-datos')} />
        </Group>

        {/* Sesiones */}
        <SectionLabel>Sesiones</SectionLabel>
        <Group>
          <Item first icon="chat" title="Gestionar sesiones" subtitle="Archivar chats inactivos, limitar activos" onPress={() => router.push({ pathname: '/settings', params: { section: 'sesiones' } })} />
        </Group>

        {/* Sistema */}
        <SectionLabel>Sistema</SectionLabel>
        <Group>
          <Item first icon="gear" title="Configuracion general" subtitle="Automatizacion, segundo plano y mas" onPress={() => router.push('/settings')} />
          <Item icon="cloud" title="Agente en la nube" subtitle="Claves, modelos y proveedores" onPress={() => router.push('/cloud')} />
          <Item icon="tasks" title="Agentes del Taller" subtitle="CLI, elegir agente, metodologia" onPress={() => router.push('/agentes-cli')} />
        </Group>

        {/* Acerca de */}
        <SectionLabel>Acerca de</SectionLabel>
        <Group>
          <Item first icon="spark" title="Inicio de sesion" subtitle="Cuenta y acceso" onPress={() => router.push('/inicio-sesion')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
