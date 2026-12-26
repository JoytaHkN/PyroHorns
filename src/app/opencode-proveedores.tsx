/**
 * Proveedores de OpenCode (brecha de la auditoría AndCode→PyroHorns): conecta pantalla a las funciones que ya existían
 * en opencode-local.ts (listIntegrations/connectProviderKey/startProviderOAuth/completeProviderOAuth) sin ninguna UI.
 */
import { Button, Input } from 'heroui-native';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, PlasmaTag, SectionLabel } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { completeProviderOAuth, connectProviderKey, listIntegrations, startProviderOAuth, type Integration } from '@/lib/opencode-local';
import { errorSummary } from '@/lib/log';
import { Spinner } from '@/components/spinner';

export default function OpenCodeProveedores() {
  const [list, setList] = useState<Integration[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [oauth, setOauth] = useState<{ providerId: string; attemptId: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    void listIntegrations()
      .then(setList)
      .catch((e: unknown) => Alert.alert('No se pudo conectar', e instanceof Error ? e.message : errorSummary(e)))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const openRow = (i: Integration) => {
    if (i.connected) return;
    setKey('');
    setCode('');
    setOauth(null);
    setOpen(open === i.id ? null : i.id);
  };

  const sendKey = (providerId: string) => {
    if (!key.trim() || busy) return;
    setBusy(true);
    void connectProviderKey(providerId, key)
      .then(() => {
        setOpen(null);
        load();
      })
      .catch((e: unknown) => Alert.alert('No se pudo conectar', e instanceof Error ? e.message : errorSummary(e)))
      .finally(() => setBusy(false));
  };

  const beginOAuth = (i: Integration) => {
    if (busy) return;
    const method = i.methods.find((m) => m.type === 'oauth');
    setBusy(true);
    void startProviderOAuth(i.id, method?.id)
      .then((r) => {
        setOauth({ providerId: i.id, attemptId: r.attemptId });
        void Linking.openURL(r.url);
      })
      .catch((e: unknown) => Alert.alert('No se pudo conectar', e instanceof Error ? e.message : errorSummary(e)))
      .finally(() => setBusy(false));
  };

  const finishOAuth = () => {
    if (!oauth || busy) return;
    setBusy(true);
    void completeProviderOAuth(oauth.providerId, oauth.attemptId, code)
      .then(() => {
        setOauth(null);
        setOpen(null);
        setCode('');
        load();
      })
      .catch((e: unknown) => Alert.alert('No se pudo completar', e instanceof Error ? e.message : errorSummary(e)))
      .finally(() => setBusy(false));
  };

  return (
    <Screen keyboard>
      <BackHeader title="Proveedores de OpenCode" subtitle="Claves y cuentas para los modelos que no son gratis" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }} keyboardShouldPersistTaps="handled">
        {loading ? (
          <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
            <Spinner />
            <T size={12} tone="muted">Encendiendo OpenCode… la primera vez puede tardar medio minuto.</T>
          </View>
        ) : !list?.length ? (
          <View style={{ padding: 24 }}>
            <T tone="muted">OpenCode no ofrece ningún proveedor con clave o inicio de sesión por ahora.</T>
          </View>
        ) : (
          <>
            <SectionLabel>Proveedores</SectionLabel>
            <Group>
              {list.map((i, idx) => (
                <View key={i.id}>
                  <Item
                    first={idx === 0}
                    icon="lock"
                    title={i.name}
                    subtitle={i.connected ? undefined : i.methods.map((m) => (m.type === 'oauth' ? 'Inicio de sesión' : 'Clave de API')).join(' · ')}
                    end={i.connected ? <PlasmaTag>Conectado</PlasmaTag> : undefined}
                    onPress={() => openRow(i)}
                  >
                    {open === i.id ? (
                      <View style={{ gap: 10, marginTop: 10 }}>
                        {i.methods.some((m) => m.type === 'key') ? (
                          <Glass style={{ borderRadius: 16, padding: 12, gap: 8 }}>
                            <Input value={key} onChangeText={setKey} placeholder="Pega tu clave de API" secureTextEntry accessibilityLabel={`Clave de ${i.name}`} />
                            <Button onPress={() => sendKey(i.id)} isDisabled={busy || !key.trim()}>
                              <Button.Label>{busy ? 'Conectando…' : 'Conectar'}</Button.Label>
                            </Button>
                          </Glass>
                        ) : null}
                        {i.methods.some((m) => m.type === 'oauth') ? (
                          <Glass style={{ borderRadius: 16, padding: 12, gap: 8 }}>
                            {oauth?.providerId === i.id ? (
                              <>
                                <T size={12} tone="muted">Se abrió la página de {i.name}. Si pide un código, pégalo aquí; si no, toca Completar igual.</T>
                                <Input value={code} onChangeText={setCode} placeholder="Código (si lo pide)" autoCapitalize="none" accessibilityLabel="Código de la página" />
                                <Button onPress={finishOAuth} isDisabled={busy}>
                                  <Button.Label>{busy ? 'Completando…' : 'Completar'}</Button.Label>
                                </Button>
                              </>
                            ) : (
                              <Button onPress={() => beginOAuth(i)} isDisabled={busy}>
                                <Button.Label>{busy ? 'Abriendo…' : `Conectar con ${i.name}`}</Button.Label>
                              </Button>
                            )}
                          </Glass>
                        ) : null}
                      </View>
                    ) : null}
                  </Item>
                </View>
              ))}
            </Group>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
