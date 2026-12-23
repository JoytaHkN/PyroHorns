/** «Mi perfil»: el centro de identidad, personalización y privacidad. Cinco apartados, cada uno con su pantalla; aquí no se edita nada. */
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
      <BackHeader title="Mi perfil" subtitle="Quién eres, qué sabe el asistente de ti y cómo quieres que responda" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <Glass raised style={{ borderRadius: 26, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {hasPhoto ? <Image source={{ uri: PHOTO().uri }} style={{ width: 56, height: 56, borderRadius: 28 }} accessibilityLabel="Tu foto" /> : <IconTile name="spark" />}
          <View style={{ flex: 1, gap: 2 }}>
            <T weight="semibold" size={18} numberOfLines={1}>{sum.who}</T>
            <T size={13} tone="muted">{sum.identity}</T>
          </View>
        </Glass>

        <SectionLabel>Mi perfil</SectionLabel>
        <Group>
          <Item first icon="spark" title="Mi identidad" subtitle={`Nombre, apodo, foto y datos personales · ${sum.identity}`} onPress={() => router.push('/perfil-identidad')} />
          <Item icon="chat" title="Lo que el asistente sabe de mí" subtitle={`Contexto y notas que usa para personalizar · ${sum.knowledge}`} onPress={() => router.push('/perfil-asistente')} />
          <Item icon="sliders" title="Preferencias" subtitle={`Idioma, estilo y detalle de las respuestas · ${sum.prefs}`} onPress={() => router.push('/perfil-preferencias')} />
          <Item icon="lock" title="Privacidad de mi información" subtitle={`Qué guarda, qué usa el asistente y cómo borrarlo · ${sum.privacy}`} onPress={() => router.push('/perfil-privacidad')} />
        </Group>

        <SectionLabel>Ajustes rápidos</SectionLabel>
        <Group>
          <Item first icon="mic" title="Voz" subtitle="Dictado, voz alta, palabra de activación y asistente" onPress={() => router.push({ pathname: '/settings', params: { section: 'voz' } })} />
          <Item icon="lock" title="Huella y acceso" subtitle="Contraseña de copia y privacidad" onPress={() => router.push('/perfil-privacidad')} />
          <Item icon="palette" title="Apariencia y temas" subtitle="Tema, color, iconos y tamaño de letra" onPress={() => router.push({ pathname: '/settings', params: { section: 'aspecto' } })} />
          <Item icon="cloud" title="Preferencias de nube" subtitle="Claves, modelos y proveedores" onPress={() => router.push('/cloud')} />
          <Item icon="lock" title="VPN" subtitle="WireGuard: solo PyroHorns, todo el teléfono o por app" onPress={() => router.push('/vpn')} />
        </Group>

        <SectionLabel>Aplicación</SectionLabel>
        <Group>
          <Item first icon="gear" title="Configuración general" subtitle="Sesiones, sistema, diagnóstico y más" onPress={() => router.push('/settings')} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
