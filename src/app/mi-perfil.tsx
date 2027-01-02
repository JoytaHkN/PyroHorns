/**
 * «Perfil»: el único menú de la identidad, las cuentas y la configuración. Cada fila abre directamente lo que dice: una pantalla propia
 * o una página de `settings.tsx` con solo ese tema. No hay un «Ajustes» general por el que pasar, y ninguna fila lleva a dos sitios.
 * `tests/mi-perfil-navegacion.test.ts` lo vigila.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { IconTile } from '@/components/icons';
import { Collapsible, Group, Item } from '@/components/list';
import { PHOTO } from '@/components/profile-fields';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { APP_BUILD } from '@/lib/app-build';
import { textoNovedades } from '@/lib/novedades';
import { chipsDeCuentas, type EstadoChip } from '@/lib/perfil-cuentas';
import { countsOf, summaryOf } from '@/lib/profile-summary';
import { refreshCuentas, useCuentasEstado } from '@/store/cuentas-estado';
import { COLOR_ERROR } from '@/theme/tokens';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';

/** Abre una página de configuración (`settings.tsx`) con solo su tema. */
const openSection = (section: string) => () => router.push({ pathname: '/settings', params: { section } });

const CHIP_COLOR: Record<EstadoChip, string | null> = { ok: '#22C55E', no: COLOR_ERROR, falta: null };
const CHIP_TEXTO: Record<EstadoChip, string> = { ok: 'conectada', no: 'sin sesión', falta: 'sin instalar' };

export default function MiPerfil() {
  // P121: cada grupo se pliega; se abre el de las cuentas, que es lo más usado.
  const [abiertos, setAbiertos] = useState({ tu: false, cuentas: true, app: false, priv: false });
  // Las cuentas se miran en Debian (como mucho cada 5 min); mientras no hay lectura, los chips salen como «sin instalar».
  const cuentas = useCuentasEstado((s) => s.status);
  useEffect(() => void refreshCuentas().catch(() => {}), []);
  const chips = chipsDeCuentas(cuentas);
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
        {/* P097: el estado de tus cuentas de un vistazo; cada chip abre «Inicio de sesión». */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 4 }}>
          {chips.map((c) => (
            <Pressable key={c.id} onPress={() => router.push({ pathname: '/inicio-sesion' })} accessibilityRole="button" accessibilityLabel={`${c.nombre}: ${CHIP_TEXTO[c.estado]}. Abrir inicio de sesión`} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
              <Glass style={{ borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: CHIP_COLOR[c.estado] ?? 'transparent', borderWidth: CHIP_COLOR[c.estado] ? 0 : 1.5, borderColor: '#8a8a94' }} />
                <T size={12} weight="medium" maxScale={1.3}>{c.nombre}</T>
              </Glass>
            </Pressable>
          ))}
        </View>

        <Collapsible title="Tú" detail="Identidad, lo que sabe el asistente y preferencias" open={abiertos.tu} onToggle={() => setAbiertos((o) => ({ ...o, tu: !o.tu }))}>
          <Group>
          <Item first icon="spark" title="Mi identidad" onPress={() => router.push('/perfil-identidad')} />
          <Item icon="chat" title="Lo que el asistente sabe de mí" onPress={() => router.push('/perfil-asistente')} />
          <Item icon="sliders" title="Preferencias" onPress={() => router.push('/perfil-preferencias')} />
          </Group>
        </Collapsible>

        <Collapsible title="Cuentas y agentes" detail="Inicio de sesión, nube y agentes del Taller" open={abiertos.cuentas} onToggle={() => setAbiertos((o) => ({ ...o, cuentas: !o.cuentas }))}>
          <Group>
          <Item first icon="lock" title="Inicio de sesión" onPress={() => router.push('/inicio-sesion')} />
          <Item icon="cloud" title="Agente en la nube" onPress={() => router.push('/cloud')} />
          <Item icon="tasks" title="Agentes del Taller" onPress={openSection('agentes')} />
          </Group>
        </Collapsible>

        <Collapsible title="La app" detail="Tema, voz, asistente, chats y diagnóstico" open={abiertos.app} onToggle={() => setAbiertos((o) => ({ ...o, app: !o.app }))}>
          <Group>
          <Item first icon="palette" title="Tema y letra" onPress={openSection('aspecto')} />
          <Item icon="mic" title="Voz y dictado" onPress={openSection('voz')} />
          <Item icon="wave" title="Asistente y automatización" onPress={openSection('asistente')} />
          <Item icon="chat" title="Archivo de chats" onPress={openSection('sesiones')} />
          <Item icon="gear" title="Segundo plano y diagnóstico" onPress={openSection('sistema')} />
          </Group>
        </Collapsible>

        <Collapsible title="Privacidad y datos" detail="Privacidad, VPN y borrar mis datos" open={abiertos.priv} onToggle={() => setAbiertos((o) => ({ ...o, priv: !o.priv }))}>
          <Group>
          <Item first icon="lock" title="Privacidad de mi información" onPress={() => router.push('/perfil-privacidad')} />
          <Item icon="lock" title="VPN" onPress={() => router.push('/vpn')} />
          <Item icon="trash" title="Borrar mis datos en internet" onPress={() => router.push('/borrar-datos')} />
          </Group>
        </Collapsible>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver las novedades de esta versión"
          onPress={() => {
            const n = textoNovedades();
            Alert.alert(n.titulo, n.mensaje, [{ text: 'Entendido' }]);
          }}
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <T size={12} tone="muted" style={{ textAlign: 'center' }}>
            {APP_BUILD} · GPL-3.0 · Ver novedades
          </T>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
