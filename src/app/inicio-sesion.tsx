import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, TextInput, View } from 'react-native';
import { addAgentListener, agentSend, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { readMailbox } from '@/lib/bank-sync';
import { getCloudKey } from '@/lib/cloud';
import { SERVICES, loginScript, logoutScript, parseStatus, pending, plain, statusScript, type Service, type Status } from '@/lib/inicio-sesion';
import { keepWorking } from '@/lib/background';
import { runJob } from '@/lib/linux-job';
import { CLOUDS, connectedClouds, statusScript as cloudStatusScript, type CloudId } from '@/lib/nubes';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { linuxState } from '@pyrohorns/llama/src/terminal';

interface Active {
  service: Service;
  id: string;
  output: string;
}

/**
 * Inicio de sesión: el lugar principal para entrar a GitHub, Claude, ChatGPT (Codex), las nubes, el correo y las llaves de modelos.
 * Lo que inicies aquí sirve en toda la app; la terminal queda solo para casos excepcionales.
 */
export default function InicioSesion() {
  const pal = usePalette();
  const installed = linuxState('debian').installed;
  const [status, setStatus] = useState<Record<Service, Status> | null>(null);
  const [clouds, setClouds] = useState<CloudId[] | null>(null);
  const [mail, setMail] = useState<string | null | undefined>(undefined);
  const [keys, setKeys] = useState<string[] | null>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [code, setCode] = useState('');
  const opened = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (installed) {
      const [a, b] = [await runJob(statusScript(), false, 'Mirando tus cuentas…'), await runJob(cloudStatusScript(), false, 'Mirando tus nubes…')];
      setStatus(parseStatus(a.output));
      setClouds(connectedClouds(b.output));
    } else {
      setStatus({ github: { state: 'falta' }, claude: { state: 'falta' }, codex: { state: 'falta' } });
      setClouds([]);
    }
    setMail((await readMailbox())?.user ?? null);
    const names: string[] = [];
    for (const c of CLOUD_COMPANIES) if (!c.keyless && (await getCloudKey(c.id).catch(() => null))) names.push(c.name);
    setKeys(names);
  }, [installed]);
  useEffect(() => void refresh().catch(() => {}), [refresh]);

  const start = async (service: Service) => {
    if (active) return;
    if (!installed) return Alert.alert('Falta Debian', 'Instálalo primero en Menú → Terminal (se hace una sola vez).');
    const id = `login:${service}:${Date.now()}`;
    let out = '';
    opened.current = null;
    setCode('');
    setActive({ service, id, output: '' });
    const release = keepWorking('Iniciando sesión…', '/inicio-sesion');
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line !== undefined) {
        out += `${e.line}\n`;
        setActive((a) => (a && a.id === id ? { ...a, output: out.slice(-4000) } : a));
        // La página se abre sola la primera vez que sale su dirección.
        const p = pending(out);
        if (p.url && opened.current !== p.url) {
          opened.current = p.url;
          void Linking.openURL(p.url);
        }
        return;
      }
      listener.remove();
      release();
      setActive(null);
      void refresh().then(() => (e.exit === 0 ? undefined : undefined));
      if (e.exit !== 0 && e.exit !== 130) Alert.alert('No se pudo iniciar sesión', plain(out).split('\n').filter(Boolean).slice(-4).join('\n').slice(0, 300) || 'Inténtalo otra vez.');
    });
    try {
      await agentStart(id, loginScript(service), false);
    } catch (e) {
      listener.remove();
      release();
      setActive(null);
      Alert.alert('No se pudo iniciar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };

  const signOut = (service: Service) =>
    Alert.alert('Cerrar sesión', `Se cierra la sesión de ${SERVICES.find((s) => s.id === service)!.label} en este teléfono. Lo que ya hiciste no se borra.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => void runJob(logoutScript(service), false, 'Cerrando sesión…').then(refresh) },
    ]);

  const info = active ? pending(active.output) : null;
  const card = { borderRadius: 20, padding: 14, gap: 8 } as const;

  return (
    <Screen>
      <BackHeader title="Inicio de sesión" subtitle="Entra una vez y vale para toda la app" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <T size={12} tone="muted">Aquí están todas las cuentas. Lo que inicies aquí queda listo para el Taller, Finanzas, «Subir a GitHub», las nubes y lo demás: no hace falta repetirlo en la terminal (la terminal queda para casos excepcionales).</T>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>CUENTAS DE PROGRAMACIÓN</T>
        {SERVICES.map((s) => {
          const st = status?.[s.id];
          const mine = active?.service === s.id;
          return (
            <Glass key={s.id} raised style={card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T size={24}>{s.emoji}</T>
                <View style={{ flex: 1 }}>
                  <T weight="semibold">{s.label}</T>
                  <T size={12} tone="muted">{st === undefined ? 'Mirando…' : st.state === 'ok' ? `✓ Conectado${st.who ? ` como ${st.who}` : ''}` : st.state === 'falta' ? 'No instalado: se instala al iniciar sesión' : 'Sin iniciar sesión'}</T>
                </View>
              </View>
              <T size={12} tone="muted">{s.blurb}</T>
              {mine && info ? (
                <View style={{ gap: 8, borderRadius: 14, borderWidth: 1, borderColor: pal.line, padding: 10 }}>
                  {!info.url && !info.code ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ActivityIndicator />
                      <T size={12} tone="muted" style={{ flex: 1 }} numberOfLines={2}>{plain(active!.output).split('\n').filter(Boolean).slice(-1)[0] ?? 'Preparando…'}</T>
                    </View>
                  ) : null}
                  {info.code ? (
                    <View style={{ gap: 4 }}>
                      <T size={12} tone="muted">Escribe este código en la página:</T>
                      <T size={28} weight="bold" selectable style={{ letterSpacing: 3, fontFamily: fonts.mono }}>{info.code}</T>
                      <View style={{ flexDirection: 'row' }}>
                        <Chip label="Copiar el código" soft onPress={() => void Clipboard.setStringAsync(info.code!)} />
                      </View>
                    </View>
                  ) : null}
                  {info.url ? (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <Chip label="Abrir la página" onPress={() => void Linking.openURL(info.url!)} />
                      <Chip label="Copiar la dirección" soft onPress={() => void Clipboard.setStringAsync(info.url!)} />
                    </View>
                  ) : null}
                  {info.needsCode ? (
                    <View style={{ gap: 6 }}>
                      <T size={12} tone="muted">Si la página te muestra un código, pégalo aquí:</T>
                      <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="Código de la página" placeholderTextColor={pal.muted} accessibilityLabel="Código de la página" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: pal.text, fontFamily: fonts.mono }} />
                      <View style={{ flexDirection: 'row' }}>
                        <Chip label="Enviar el código" onPress={() => (code.trim() ? (agentSend(active!.id, code.trim()), setCode('')) : undefined)} />
                      </View>
                    </View>
                  ) : null}
                  <Chip label="Cancelar" soft onPress={() => agentStop(active!.id)} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Chip label={st?.state === 'ok' ? 'Entrar con otra cuenta' : 'Iniciar sesión'} soft={st?.state === 'ok'} onPress={() => void start(s.id)} />
                  {st?.state === 'ok' ? <Chip label="Cerrar sesión" soft onPress={() => signOut(s.id)} /> : null}
                </View>
              )}
            </Glass>
          );
        })}

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>NUBES DE ARCHIVOS</T>
        <Glass raised style={card}>
          {CLOUDS.map((c) => (
            <T key={c.id} size={13}>{`${clouds?.includes(c.id) ? '✓' : '·'} ${c.label}`}</T>
          ))}
          <T size={12} tone="muted">Sirven para traer material, sincronizar las notas y leer tu Drive. Cada una se conecta en Nubes (Google, OneDrive y Dropbox abren su página; WebDAV pide dirección, usuario y clave).</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Abrir Nubes" onPress={() => router.push('/nubes')} />
          </View>
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>CORREO DEL BANCO</T>
        <Glass raised style={card}>
          <T size={13}>{mail === undefined ? 'Mirando…' : mail ? `✓ ${mail} (Gmail por IMAP)` : '· Sin correo conectado'}</T>
          <T size={12} tone="muted">Para que Finanzas lea los avisos del banco. Se conecta en Finanzas → Más → Correos del banco, con una contraseña de aplicación.</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Abrir Finanzas" onPress={() => router.push('/finanzas')} />
          </View>
        </Glass>

        <T size={12} weight="semibold" tone="muted" style={{ letterSpacing: 1.2, marginTop: 6 }}>LLAVES DE MODELOS EN LA NUBE</T>
        <Glass raised style={card}>
          <T size={13}>{keys === null ? 'Mirando…' : keys.length ? `✓ ${keys.join(', ')}` : '· Ninguna llave guardada'}</T>
          <T size={12} tone="muted">Gemini, OpenRouter, NVIDIA, DeepSeek y otros: sirven para el chat, la materia de Drive y los avisos del banco. Se guardan cifradas en el teléfono.</T>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Abrir las llaves" onPress={() => router.push('/cloud')} />
          </View>
        </Glass>
      </ScrollView>
    </Screen>
  );
}
