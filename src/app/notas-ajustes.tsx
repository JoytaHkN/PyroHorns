import { File, Directory } from 'expo-file-system';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { unzipFiles } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';
import { Fold } from '@/components/finanzas/ui';
import { NotesGate } from '@/components/notas/bloqueo';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { fromTakeout } from '@/lib/keep';
import { CLOUDS, connectedClouds, statusScript, type CloudId } from '@/lib/nubes';
import { runJob } from '@/lib/linux-job';
import { syncNotas, syncingNotes } from '@/lib/notas-sync-run';
import { useNotasSync } from '@/store/notas-sync';
import { biometricAvailable, authenticate, checkPin, clearPin, setPin as savePin, validPin } from '@/lib/notes-lock';
import { fileName, fromMarkdown, toMarkdown } from '@/lib/note-tools';
import { pickDocuments } from '@/lib/pick';
import { uid, useChat } from '@/store/chat';
import { useNotesGate, useNotesLock } from '@/store/notes-lock';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

/** Ajustes de las notas (como los de Open Keep): seguridad, datos y sincronización. */
export default function NotasAjustes() {
  return (
    <NotesGate>
      <Ajustes />
    </NotesGate>
  );
}

function Ajustes() {
  const pal = usePalette();
  const lock = useNotesLock();
  const save = useChat((s) => s.saveItem);
  const [bio, setBio] = useState(false);
  const sync = useNotasSync();
  const [clouds, setClouds] = useState<CloudId[] | null>(null);
  const [syncing, setSyncing] = useState(syncingNotes());
  const [form, setForm] = useState<'nuevo' | 'cambiar' | null>(null);
  const [old, setOld] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  useEffect(() => void biometricAvailable().then(setBio), []);
  useEffect(() => void runJob(statusScript(), false, 'Mirando tus cuentas…').then((r) => setClouds(connectedClouds(r.output)), () => setClouds([])), []);
  const syncNow = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      Alert.alert('Sincronizado', await syncNotas());
    } catch (e) {
      const message = e instanceof Error ? e.message : 'No se pudo sincronizar.';
      sync.set({ report: `${new Date().toLocaleString('es-CL')} · No se pudo: ${message}` });
      Alert.alert('No se pudo sincronizar', message);
    } finally {
      setSyncing(false);
    }
  };

  const input = { borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: pal.text, fontFamily: fonts.ui, fontSize: 18 } as const;
  const field = (value: string, set: (t: string) => void, placeholder: string) => (
    <TextInput value={value} onChangeText={(t) => set(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry autoComplete="off" importantForAutofill="no" placeholder={placeholder} placeholderTextColor={pal.muted} accessibilityLabel={placeholder} style={input} />
  );

  const submit = async () => {
    if (!validPin(pin)) return Alert.alert('PIN', 'Debe tener de 4 a 6 dígitos.');
    if (pin !== again) return Alert.alert('PIN', 'Los dos PIN no coinciden.');
    if (form === 'cambiar' && !(await checkPin(old))) return Alert.alert('PIN', 'El PIN actual no es correcto.');
    await savePin(pin);
    lock.set({ enabled: true, failures: 0 });
    useNotesGate.getState().set({ unlocked: true });
    setForm(null);
    setOld('');
    setPin('');
    setAgain('');
    Alert.alert('Listo', form === 'cambiar' ? 'PIN cambiado.' : 'Las notas quedan bloqueadas con tu PIN.');
  };
  const turnOff = () =>
    Alert.alert('Quitar el bloqueo', 'Las notas se abrirán sin PIN.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => void clearPin().then(() => lock.set({ enabled: false, biometric: false, failures: 0 })) },
    ]);
  const toggleBio = async () => {
    if (lock.biometric) return lock.set({ biometric: false });
    if (await authenticate('Confirma tu huella para usarla con las notas')) lock.set({ biometric: true });
  };

  const importMd = async () => {
    try {
      let n = 0;
      for (const f of await pickDocuments({ multiple: true })) {
        if (!/\.(md|markdown|txt)$/i.test(f.name) || f.size > 2_000_000) continue;
        save(fromMarkdown(f.name, await new File(f.uri).text(), uid(), Date.now()));
        n++;
      }
      Alert.alert('Importar', n ? `${n} notas importadas.` : 'No elegiste archivos .md.');
    } catch (e) {
      Alert.alert('No se pudo importar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };
  const importKeep = async () => {
    try {
      let added = 0;
      let skipped = 0;
      const known = useChat.getState().items.filter((i) => i.kind === 'note');
      const take = (json: string) => {
        const note = fromTakeout(json, uid);
        if (!note || known.some((k) => k.createdAt === note.createdAt && k.text === note.text)) return void skipped++;
        save(note);
        known.push(note);
        added++;
      };
      for (const f of await pickDocuments({ multiple: true })) {
        if (/\.zip$/i.test(f.name)) {
          for (const inner of await unzipFiles(f.uri)) if (/\.json$/i.test(inner.name)) take(await new File(inner.uri).text());
        } else if (/\.json$/i.test(f.name) && f.size < 2_000_000) take(await new File(f.uri).text());
      }
      Alert.alert('Importar de Keep', `${added} notas importadas${skipped ? `, ${skipped} repetidas o que no eran notas` : ''}.`);
    } catch (e) {
      Alert.alert('No se pudo importar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };
  const exportMd = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      const used = new Set<string>();
      let n = 0;
      for (const note of useChat.getState().items.filter((i) => i.kind === 'note')) {
        let name = fileName(note);
        while (used.has(name.toLowerCase())) name = name.replace(/\.md$/, ` (${++n}).md`);
        used.add(name.toLowerCase());
        await folder.createFile(name, 'text/markdown').write(toMarkdown(note));
      }
      Alert.alert('Exportadas', `${used.size} notas en «${folder.name}».`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) Alert.alert('No se pudo exportar', e instanceof Error ? e.message : 'Inténtalo otra vez.');
    }
  };

  return (
    <Screen keyboard>
      <BackHeader title="Ajustes de notas" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Fold emoji="🔒" title="Seguridad" summary={lock.enabled ? `Bloqueo con PIN${lock.biometric ? ' y huella' : ''}` : 'Sin bloqueo'} open>
          <T size={12} tone="muted">Pide un PIN de 4 a 6 dígitos (y, si quieres, tu huella) para abrir las notas. Tus notas ya van cifradas en el teléfono; esto cierra la pantalla de notas. Se vuelve a pedir si sales de la app más de 30 segundos.</T>
          {!lock.enabled && !form ? <Pill small primary label="Activar el bloqueo" onPress={() => setForm('nuevo')} /> : null}
          {lock.enabled && !form ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Cambiar el PIN" soft onPress={() => setForm('cambiar')} />
              {bio ? <Chip label={lock.biometric ? '✓ Huella activada' : 'Usar huella'} soft={!lock.biometric} onPress={() => void toggleBio()} /> : null}
              <Chip label="Quitar el bloqueo" soft onPress={turnOff} />
            </View>
          ) : null}
          {form ? (
            <View style={{ gap: 8 }}>
              {form === 'cambiar' ? field(old, setOld, 'PIN actual') : null}
              {field(pin, setPin, 'PIN nuevo (4 a 6 dígitos)')}
              {field(again, setAgain, 'Repite el PIN')}
              <T size={12} tone="muted">Si lo olvidas, puedes quitar el bloqueo con la huella o la clave de tu teléfono; las notas no se pierden.</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pill small primary label="Guardar" onPress={() => void submit()} />
                <Pill small label="Cancelar" onPress={() => (setForm(null), setOld(''), setPin(''), setAgain(''))} />
              </View>
            </View>
          ) : null}
        </Fold>
        <Fold emoji="📂" title="Mis datos" summary="Importar y exportar notas">
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip label="⬇ Importar .md" soft onPress={() => void importMd()} />
            <Chip label="⬇ Importar de Google Keep" soft onPress={() => void importKeep()} />
            <Chip label="⬆ Exportar todas (.md)" soft onPress={() => void exportMd()} />
          </View>
          <T size={12} tone="muted">Para traer tus notas de Google Keep: en takeout.google.com exporta solo «Keep» y elige el .zip aquí (o sus archivos .json).</T>
        </Fold>
        <Fold emoji="☁️" title="Sincronizar" summary={sync.cloud ? `${CLOUDS.find((c) => c.id === sync.cloud)?.label ?? ''}${sync.auto ? ' · sola' : ''}` : 'Sin nube elegida'}>
          <T size={12} tone="muted">Guarda tus notas en un archivo de tu nube (carpeta «PyroHorns») y las mantiene iguales en todos tus aparatos: gana la versión más nueva de cada nota y lo que borras no vuelve. Usa Nubes (rclone, dentro de Debian). Ojo: el archivo sube sin cifrar a tu cuenta.</T>
          {clouds === null ? <T size={12} tone="muted">Mirando tus cuentas…</T> : null}
          {clouds && !clouds.length ? <Chip label="Conectar una nube en Nubes" onPress={() => router.push('/nubes')} /> : null}
          {clouds?.length ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {clouds.map((id) => (
                <Chip key={id} label={CLOUDS.find((c) => c.id === id)!.label} soft={sync.cloud !== id} onPress={() => sync.set({ cloud: sync.cloud === id ? null : id, base: {}, last: 0 })} />
              ))}
            </View>
          ) : null}
          {sync.cloud === 'drive' ? <T size={11} tone="muted">Si conectaste Drive en «solo lectura» no se podrá subir: ciérralo en Nubes y vuelve a iniciar sesión sin esa opción, o usa OneDrive o Dropbox.</T> : null}
          {sync.cloud ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Pill small primary label={syncing ? 'Sincronizando…' : 'Sincronizar ahora'} onPress={() => void syncNow()} />
              <Chip label={sync.auto ? '✓ Sola al abrir las notas' : 'Sola al abrir las notas'} soft={!sync.auto} onPress={() => sync.set({ auto: !sync.auto })} />
            </View>
          ) : null}
          {sync.report ? <T size={12} selectable>{sync.report}</T> : null}
        </Fold>
      </ScrollView>
    </Screen>
  );
}
