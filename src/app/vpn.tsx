import { File } from 'expo-file-system';
import { Button, useToast } from 'heroui-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Tile3D } from '@/components/icons';
import { pickDocuments } from '@/lib/pick';
import { Group, Item, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { errorSummary } from '@/lib/log';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import {
  launchableApps,
  vpnClear,
  vpnGetScope,
  vpnHasConf,
  vpnOpenSystemSettings,
  vpnPrepared,
  vpnRequestPermission,
  vpnSaveConf,
  vpnSetScope,
  vpnStart,
  vpnStatus,
  vpnStop,
  type VpnScope,
  type VpnStatus,
} from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';

const SCOPES: { id: VpnScope; emoji: string; title: string; hint: string }[] = [
  { id: 'app', emoji: '🔥', title: 'Solo PyroHorns', hint: 'Solo el tráfico de esta app pasa por el túnel' },
  { id: 'all', emoji: '📱', title: 'Todo el teléfono', hint: 'Todas las apps pasan por el túnel' },
  { id: 'except', emoji: '🧩', title: 'Todo menos las apps elegidas', hint: 'Las que marques abajo salen sin VPN' },
];

const mb = (b?: number) => (b ? `${(b / 1048576).toFixed(1)} MB` : '0 MB');
const STATE: Record<VpnStatus['state'], string> = { up: 'Conectada', down: 'Desconectada', connecting: 'Conectando…', error: 'Error' };

/**
 * P94 — VPN propia con WireGuard (decidida el 2026-12-05). El perfil (.conf) se guarda cifrado con el almacén de Android y no
 * entra en la copia. El túnel corre en su propio proceso: sigue aunque se cierre la app. Mosaico «VPN PyroHorns» en Ajustes rápidos.
 */
export default function Vpn() {
  const pal = usePalette();
  const { toast } = useToast();
  const [has, setHas] = useState(() => (Platform.OS === 'android' ? vpnHasConf() : false));
  const [status, setStatus] = useState<VpnStatus>(() => vpnStatus());
  const [scope, setScope] = useState(() => vpnGetScope());
  const [paste, setPaste] = useState('');
  const [showApps, setShowApps] = useState(false);
  const apps = useMemo(() => (showApps ? launchableApps() : []), [showApps]);

  useEffect(() => {
    const t = setInterval(() => setStatus(vpnStatus()), 2000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setStatus(vpnStatus()));
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);

  const save = (text: string) => {
    const error = vpnSaveConf(text.trim());
    if (error) {
      toast.show({ variant: 'danger', label: 'Perfil no válido', description: error });
      return;
    }
    setHas(true);
    setPaste('');
    toast.show({ variant: 'success', label: 'Perfil guardado (cifrado)', description: 'Ya puedes conectar.' });
  };

  const pick = async () => {
    try {
      const [picked] = await pickDocuments();
      if (!picked) return;
      save(await new File(picked.uri).text());
    } catch (e) {
      toast.show({ variant: 'danger', label: 'No se pudo leer el archivo', description: errorSummary(e) });
    }
  };

  const choose = (next: VpnScope) => {
    vpnSetScope(next, scope.apps);
    setScope({ ...scope, scope: next });
    if (status.state === 'up') toast.show({ label: 'Reconecta para aplicar el cambio' });
  };

  const toggleApp = (pkg: string) => {
    const list = scope.apps.includes(pkg) ? scope.apps.filter((p) => p !== pkg) : [...scope.apps, pkg];
    vpnSetScope(scope.scope, list);
    setScope({ ...scope, apps: list });
  };

  const permSub = useRef<ReturnType<typeof AppState.addEventListener> | null>(null);
  useEffect(() => () => { permSub.current?.remove(); }, []);

  const connect = () => {
    // Android 13+: sin este permiso no se ve la notificación de «VPN conectada» ni el aviso si se cae.
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) void PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => null);
    if (!vpnPrepared()) {
      // Android pide permiso la primera vez; al volver se comprueba.
      vpnRequestPermission();
      permSub.current?.remove();
      permSub.current = AppState.addEventListener('change', (s) => {
        if (s !== 'active') return;
        permSub.current?.remove();
        permSub.current = null;
        if (vpnPrepared()) vpnStart();
        else toast.show({ label: 'Sin permiso de VPN', description: 'Hace falta aceptarlo para conectar.' });
      });
      return;
    }
    vpnStart();
  };

  const remove = () =>
    Alert.alert('¿Borrar el perfil de VPN?', 'Se desconecta y se borra la clave guardada en este teléfono.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => (vpnClear(), setHas(false)) },
    ]);

  const up = status.state === 'up' || status.state === 'connecting';
  return (
    <Screen keyboard>
      <BackHeader title="VPN" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <SectionLabel>Estado</SectionLabel>
        <Group>
          <Item
            first
            icon="lock"
            tile={<Tile3D emoji="🛡️" on={status.state === 'up'} />}
            title={STATE[status.state]}
            subtitle={
              status.state === 'error'
                ? status.error ?? 'No se pudo conectar'
                : status.state === 'up'
                  ? `↓ ${mb(status.rx)} · ↑ ${mb(status.tx)}${status.handshakeAgoS !== undefined && status.handshakeAgoS >= 0 ? ` · servidor hace ${status.handshakeAgoS} s` : ''}`
                  : has
                    ? 'Perfil guardado'
                    : 'Importa un perfil de WireGuard (.conf) para empezar'
            }
          />
        </Group>
        {has ? (
          <Button onPress={up ? vpnStop : connect}>
            <Button.Label>{up ? 'Desconectar' : 'Conectar'}</Button.Label>
          </Button>
        ) : null}

        <SectionLabel>Alcance</SectionLabel>
        <Group>
          {SCOPES.map((s, i) => (
            <Item
              key={s.id}
              first={i === 0}
              icon="lock"
              tile={<Tile3D emoji={s.emoji} on={scope.scope === s.id} />}
              title={s.title}
              subtitle={s.hint}
              onPress={() => choose(s.id)}
              end={scope.scope === s.id ? <T size={15}>✓</T> : undefined}
            />
          ))}
        </Group>
        {scope.scope === 'except' ? (
          <>
            <Pressable onPress={() => setShowApps((v) => !v)} accessibilityRole="button" style={{ padding: 6 }}>
              <T size={13} tone="muted">{showApps ? '▾ Ocultar apps' : `▸ Elegir apps sin VPN (${scope.apps.length})`}</T>
            </Pressable>
            {showApps ? (
              <Group>
                {apps.map((a, i) => (
                  <Item key={a.pkg} first={i === 0} icon="box" title={a.label} subtitle={a.pkg} onPress={() => toggleApp(a.pkg)} end={scope.apps.includes(a.pkg) ? <T size={15}>✓</T> : undefined} />
                ))}
              </Group>
            ) : null}
          </>
        ) : null}

        <SectionLabel>Si se cae el túnel</SectionLabel>
        <T size={12} tone="muted">
          PyroHorns te avisa en la notificación. Para que no salga nada sin VPN, activa en Android «VPN siempre activa» y «Bloquear
          conexiones sin VPN» para PyroHorns.
        </T>
        <Button variant="secondary" onPress={vpnOpenSystemSettings}>
          <Button.Label>Abrir ajustes de VPN de Android</Button.Label>
        </Button>

        <SectionLabel>Perfil</SectionLabel>
        <T size={12} tone="muted">
          Un archivo .conf de WireGuard de tu servidor o proveedor (Proton, Mullvad…). Lleva tu clave privada: se guarda cifrada en este
          teléfono y no entra en la copia de seguridad.
        </T>
        <Button variant="secondary" onPress={() => void pick()}>
          <Button.Label>{has ? 'Reemplazar desde un archivo' : 'Importar desde un archivo'}</Button.Label>
        </Button>
        <TextInput
          value={paste}
          onChangeText={setPaste}
          placeholder="…o pega aquí el contenido del .conf"
          placeholderTextColor={pal.muted}
          multiline
          style={{ minHeight: 90, color: pal.text, fontFamily: fonts.mono, fontSize: 12, borderWidth: 1, borderColor: pal.line, borderRadius: 12, padding: 10 }}
        />
        {paste.trim() ? (
          <Button onPress={() => save(paste)}>
            <Button.Label>Guardar perfil</Button.Label>
          </Button>
        ) : null}
        {has ? (
          <Pressable onPress={remove} accessibilityRole="button" style={{ padding: 8, alignSelf: 'center' }}>
            <T size={13} tone="muted">Borrar el perfil</T>
          </Pressable>
        ) : null}
        <View style={{ height: 4 }} />
      </ScrollView>
    </Screen>
  );
}
