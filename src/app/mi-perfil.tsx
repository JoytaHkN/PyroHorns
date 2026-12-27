/**
 * «Perfil»: el único menú de la identidad, las cuentas y la configuración. Cada fila abre directamente lo que dice: una pantalla propia
 * o una página de `settings.tsx` con solo ese tema. No hay un «Ajustes» general por el que pasar, y ninguna fila lleva a dos sitios.
 * `tests/mi-perfil-navegacion.test.ts` lo vigila.
 */
import { router } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { IconTile } from '@/components/icons';
import { Group, Item, SectionLabel } from '@/components/list';
import { PHOTO } from '@/components/profile-fields';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { APP_BUILD } from '@/lib/app-build';
import { countsOf, summaryOf } from '@/lib/profile-summary';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

/** Abre una página de configuración (`settings.tsx`) con solo su tema. */
const openSection = (section: string) => () => router.push({ pathname: '/settings', params: { section } });

export default function MiPerfil() {
  const profile = useChat((s) => s.profile);
  const prefs = useSettings((s) => s.prefs);
  const use = useSettings((s) => s.profileUse);
  const sum = summaryOf(profile, prefs, use);
  const hasPhoto = countsOf(profile, 'identidad').photo;

  return (
    <Screen tabs>
      <BackHeader title="Perfil" subtitle="Tú, tus cuentas y cómo funciona la app" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        {/* Cabecera de identidad */}
        <Glass raised style={{ borderRadius: 26, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {hasPhoto ? <Image source={{ uri: PHOTO().uri }} style={{ width: 56, height: 56, borderRadius: 28 }} accessibilityLabel="Tu foto" /> : <IconTile name="spark" />}
          <View style={{ flex: 1, gap: 2 }}>
            <T weight="semibold" size={18} numberOfLines={1}>{sum.who}</T>
            <T size={13} tone="muted">{sum.identity}</T>
          </View>
        </Glass>

        <SectionLabel>Tú</SectionLabel>
        <Group>
          <Item first icon="spark" title="Mi identidad" subtitle="Nombre, apodo, foto y datos personales" onPress={() => router.push('/perfil-identidad')} />
          <Item icon="chat" title="Lo que el asistente sabe de mí" subtitle="Contexto, notas y lo que ha aprendido" onPress={() => router.push('/perfil-asistente')} />
          <Item icon="sliders" title="Preferencias" subtitle="Idioma, estilo y detalle de las respuestas, voz alta y búsqueda" onPress={() => router.push('/perfil-preferencias')} />
        </Group>

        <SectionLabel>Cuentas y agentes</SectionLabel>
        <Group>
          <Item first icon="lock" title="Inicio de sesión" subtitle="GitHub, Claude, ChatGPT, nubes, correo y llaves: una sola vez para toda la app" onPress={() => router.push('/inicio-sesion')} />
          <Item icon="cloud" title="Agente en la nube" subtitle="Claves y modelos de Gemini, NVIDIA y OpenRouter" onPress={() => router.push('/cloud')} />
          <Item icon="tasks" title="Agentes del Taller" subtitle="Elegir agente, versiones, metodología, proveedores, MCP y repositorios" onPress={openSection('agentes')} />
        </Group>

        <SectionLabel>La app</SectionLabel>
        <Group>
          <Item first icon="palette" title="Tema y letra" subtitle="Tema oscuro, color, iconos y tamaño de letra" onPress={openSection('aspecto')} />
          <Item icon="mic" title="Voz y dictado" subtitle="Dictado sin conexión, voz alta y voces" onPress={openSection('voz')} />
          <Item icon="wave" title="Asistente y automatización" subtitle="Gesto de asistente, acciones, rutinas, tareas y alarmas" onPress={openSection('asistente')} />
          <Item icon="chat" title="Archivo de chats" subtitle="Archivar solos los chats viejos y limitar los activos" onPress={openSection('sesiones')} />
          <Item icon="gear" title="Segundo plano y diagnóstico" subtitle="Cierre automático, batería, diagnóstico y rendimiento" onPress={openSection('sistema')} />
        </Group>

        <SectionLabel>Privacidad y datos</SectionLabel>
        <Group>
          <Item first icon="lock" title="Privacidad de mi información" subtitle="Qué usa el asistente, huella, copia de seguridad y borrar mi perfil y mis chats" onPress={() => router.push('/perfil-privacidad')} />
          <Item icon="lock" title="VPN" subtitle="WireGuard: solo PyroHorns, todo el teléfono o por app" onPress={() => router.push('/vpn')} />
          <Item icon="trash" title="Borrar mis datos en internet" subtitle="Redacta la solicitud a empresas y sitios; tú la envías" onPress={() => router.push('/borrar-datos')} />
        </Group>

        <T size={12} tone="muted" style={{ textAlign: 'center', marginTop: 12 }}>
          {APP_BUILD} · GPL-3.0
        </T>
      </ScrollView>
    </Screen>
  );
}
