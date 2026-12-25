/** Finanzas: cómo entran solos los avisos del banco (A, notificaciones; B, correo por IMAP). */
import { bankAllowed, bankSettings } from '@pyrohorns/llama';
import { useEffect, useState } from 'react';
import { AppState, Platform, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { forgetMailbox, mailCredentialsChanged, readMailbox, saveMailbox, syncMail, takeNotices, type Mailbox } from '@/lib/bank-sync';
import { errorSummary } from '@/lib/log';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Glass } from './glass';
import { Tile3D } from './icons';
import { Group, Item, SectionLabel } from './list';
import { Pill } from './premium';
import { T } from './text';

export function BankSources() {
  const pal = usePalette();
  const [allowed, setAllowed] = useState(bankAllowed);
  const [box, setBox] = useState<Mailbox | null>(null);
  const [form, setForm] = useState<{ host: string; user: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const sync = async (loud: boolean) => {
    setBusy(true);
    try {
      const added = takeNotices() + (await syncMail());
      if (loud || added) Alert.alert('Avisos del banco', added ? `${added} movimientos nuevos.` : 'No hay nada nuevo.');
    } catch (e) {
      if (loud) Alert.alert('No se pudo leer el correo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void readMailbox().then(setBox);
    void sync(false);
    // Al volver de los ajustes de Android se mira de nuevo el permiso.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAllowed(bankAllowed()));
    return () => sub.remove();
  }, []);

  if (Platform.OS !== 'android') return null;

  const connect = async () => {
    if (!form) return;
    const next = { host: form.host.trim(), user: form.user.trim(), password: form.password.replace(/\s/g, ''), last: 0 };
    if (!next.host || !next.user || !next.password) return Alert.alert('Faltan datos', 'Completa el correo y la contraseña de aplicación.');
    await saveMailbox(next);
    mailCredentialsChanged();
    setBox(next);
    setForm(null);
    void sync(true);
  };
  const disconnect = () =>
    Alert.alert('¿Desconectar el correo?', 'Se borra la contraseña del teléfono. Los movimientos ya anotados se quedan.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', style: 'destructive', onPress: () => void forgetMailbox().then(() => setBox(null)) },
    ]);
  const input = { borderWidth: 1, borderColor: pal.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: pal.ink, fontFamily: fonts.ui, fontSize: 15 } as const;

  return (
    <>
      <SectionLabel>Que entren solos</SectionLabel>
      <Group>
        <Item
          first
          icon="spark"
          tile={<Tile3D emoji="🔔" size={36} />}
          title={allowed ? 'Notificaciones: activado' : 'Leer las notificaciones'}
          subtitle={allowed ? 'Se anotan los avisos de tu app de correo y de tu banco' : 'Activa «Finanzas de PyroHorns» en la pantalla que se abre'}
          onPress={bankSettings}
        />
        <Item
          icon="note"
          tile={<Tile3D emoji="✉️" size={36} />}
          title={box ? box.user : 'Conectar un correo (IMAP)'}
          subtitle={box ? 'Toca para desconectarlo' : 'Gmail con contraseña de aplicación'}
          onPress={() => (box ? disconnect() : setForm(form ? null : { host: 'imap.gmail.com', user: '', password: '' }))}
        />
      </Group>
      {box ? (
        <View style={{ flexDirection: 'row' }}>
          <Pill small label={busy ? 'Leyendo…' : 'Leer ahora'} icon="search" onPress={() => (busy ? undefined : void sync(true))} />
        </View>
      ) : null}
      {form ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextInput value={form.user} onChangeText={(user) => setForm({ ...form, user })} autoComplete="email" textContentType="username" importantForAutofill="yes" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="tu.correo@gmail.com" accessibilityLabel="Correo" placeholderTextColor={pal.muted} style={input} />
          <TextInput value={form.password} onChangeText={(password) => setForm({ ...form, password })} secureTextEntry autoComplete="password" textContentType="password" importantForAutofill="yes" autoCapitalize="none" autoCorrect={false} placeholder="Contraseña de aplicación" accessibilityLabel="Contraseña de aplicación" placeholderTextColor={pal.muted} style={input} />
          <TextInput value={form.host} onChangeText={(host) => setForm({ ...form, host })} autoCapitalize="none" autoCorrect={false} placeholder="Servidor IMAP" accessibilityLabel="Servidor IMAP" placeholderTextColor={pal.muted} style={input} />
          <View style={{ flexDirection: 'row' }}>
            <Pill small primary label="Conectar" onPress={() => void connect()} />
          </View>
          <T size={12} tone="muted">La contraseña de aplicación se crea en tu cuenta de Google → Seguridad (pide la verificación en dos pasos). Queda cifrada en el teléfono.</T>
          <T size={12} tone="muted">Si tus avisos llegan a Outlook o Hotmail: allí crea una regla que los redirija a ese Gmail (Configuración → Correo → Reglas → Redirigir a).</T>
        </Glass>
      ) : null}
    </>
  );
}
