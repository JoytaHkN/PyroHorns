import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { makeDirectoryAsync as legacyMkdir, copyAsync as legacyCopy } from 'expo-file-system/legacy';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { hasAllFilesAccess, scanSeal } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { KINDS, TINTS, sealName, type SealKind } from '@/lib/sellos';
import { errorSummary } from '@/lib/log';
import { uid } from '@/store/chat';
import { useSellos } from '@/store/sellos';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const folder = () => {
  const dir = new Directory(Paths.document, 'sellos');
  dir.create({ idempotent: true, intermediates: true });
  return dir.uri.replace(/^file:\/\//, '').replace(/\/$/, '');
};
const plain = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));

/** Firmas y huellas propias: se fotografían sobre papel, se les quita el fondo y quedan listas para pegarlas en tus documentos. */
export default function Sellos() {
  const pal = usePalette();
  const { seals, add, remove, rename } = useSellos();
  const [kind, setKind] = useState<SealKind>('firma');
  const [src, setSrc] = useState<string | null>(null);
  const [tint, setTint] = useState<'original' | 'negro' | 'azul'>('original');
  const [sens, setSens] = useState(1);
  const [preview, setPreview] = useState<{ path: string; w: number; h: number } | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const draft = useRef(uid());
  const rev = useRef(0);

  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

  // Se vuelve a sacar la tinta al cambiar el color o la sensibilidad.
  useEffect(() => {
    if (!src) return;
    const mine = ++rev.current;
    setBusy(true);
    const timer = setTimeout(() => {
      scanSeal(plain(src), tint, sens, `${folder()}/${draft.current}-${mine}.png`)
        .then((r) => mine === rev.current && setPreview(r))
        .catch((e) => mine === rev.current && (setPreview(null), fail(e)))
        .finally(() => mine === rev.current && setBusy(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [src, tint, sens]);

  const pick = async (source: 'camera' | 'galeria') => {
    try {
      if (source === 'camera') {
        const ok = await ImagePicker.requestCameraPermissionsAsync();
        if (!ok.granted) return Alert.alert('Sin permiso de cámara', 'Actívalo en los ajustes del teléfono.');
      }
      const shot = source === 'camera' ? await ImagePicker.launchCameraAsync({ quality: 1 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (shot.canceled || !shot.assets[0]) return;
      draft.current = uid();
      setPreview(null);
      setName(sealName(kind, seals));
      setSrc(shot.assets[0].uri);
    } catch (e) {
      fail(e);
    }
  };

  const discard = () => {
    // Se borran los intentos que no se guardaron.
    try {
      for (const f of new Directory(`file://${folder()}`).list()) if (f instanceof File && f.name.startsWith(draft.current) && f.uri !== (preview ? `file://${preview.path}` : '')) f.delete();
    } catch {
      // sin problema: quedan en la carpeta de la app
    }
  };

  const save = () => {
    if (!preview) return;
    add({ id: draft.current, name: name.trim() || sealName(kind, seals), kind, path: preview.path, w: preview.w, h: preview.h, at: Date.now() });
    discard();
    setSrc(null);
    setPreview(null);
    Alert.alert('Guardada', 'Ya la puedes pegar en tus documentos desde el Escáner (✍ Firmar).');
  };

  const exportPng = async (path: string, label: string) => {
    if (!hasAllFilesAccess()) return Alert.alert('Falta el acceso a los archivos', 'Actívalo en Modelos → «Acceso a todos los archivos» para guardar el PNG en Documentos.');
    try {
      const destDir = 'file:///storage/emulated/0/Documents/PyroHorns/Firmas';
      await legacyMkdir(destDir, { intermediates: true });
      const fileName = `${label.replace(/[\\/:*?"<>|]+/g, ' ')}.png`;
      await legacyCopy({ from: `file://${path}`, to: `${destDir}/${fileName}` });
      Alert.alert('Guardado', `«${label}.png» está en Documentos → PyroHorns → Firmas, con fondo transparente.`);
    } catch (e) {
      fail(e);
    }
  };

  const checker = { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: pal.line, overflow: 'hidden' as const };

  return (
    <Screen keyboard>
      <BackHeader title="Firmas y huellas" subtitle="Tuyas, sin fondo, para tus documentos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {src ? (
          <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
            <T weight="semibold">{KINDS.find((k) => k.id === kind)!.label}: vista con fondo blanco</T>
            <View style={{ ...checker, height: 220, alignItems: 'center', justifyContent: 'center' }}>
              {preview ? <Image source={{ uri: `file://${preview.path}` }} resizeMode="contain" style={{ width: '100%', height: '100%' }} /> : <ActivityIndicator />}
              {busy && preview ? <ActivityIndicator style={{ position: 'absolute', top: 8, right: 8 }} /> : null}
            </View>
            <T size={12} tone="muted">Color de la tinta</T>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {TINTS.map((t) => (
                <Chip key={t.id} label={t.label} soft={tint !== t.id} onPress={() => setTint(t.id)} />
              ))}
            </View>
            <T size={12} tone="muted">Si faltan trazos claros, sube la sensibilidad; si queda sucio, bájala.</T>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Chip label="－ Menos" soft onPress={() => setSens((v) => Math.max(0.4, +(v - 0.2).toFixed(1)))} />
              <T size={13}>{`Sensibilidad ${sens.toFixed(1)}`}</T>
              <Chip label="＋ Más" soft onPress={() => setSens((v) => Math.min(3, +(v + 0.2).toFixed(1)))} />
            </View>
            <TextInput value={name} onChangeText={setName} placeholder="Nombre" placeholderTextColor={pal.muted} accessibilityLabel="Nombre" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: pal.text, fontFamily: fonts.ui }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={save} disabled={!preview || busy} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 999, backgroundColor: pal.ink, opacity: !preview || busy ? 0.5 : 1 }}>
                <T weight="semibold" style={{ color: pal.bg }}>✓ Guardar</T>
              </Pressable>
              <Pressable onPress={() => (discard(), setSrc(null), setPreview(null))} accessibilityRole="button" style={{ paddingHorizontal: 16, justifyContent: 'center' }}>
                <T>Descartar</T>
              </Pressable>
            </View>
          </Glass>
        ) : (
          <>
            <T size={12} tone="muted">Firma (o entinta tu dedo) en una hoja blanca, con buena luz, y fotografíala de frente. La app quita el papel y las sombras y deja solo la tinta, lista para pegarla en tus documentos escaneados.</T>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {KINDS.map((k) => (
                <Chip key={k.id} label={`${k.emoji} ${k.label}`} soft={kind !== k.id} onPress={() => setKind(k.id)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => void pick('camera')} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 18, paddingVertical: 18, backgroundColor: pal.ink }}>
                <T size={26}>📷</T>
                <T weight="semibold" style={{ color: pal.bg }}>Fotografiar</T>
              </Pressable>
              <Pressable onPress={() => void pick('galeria')} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 18, paddingVertical: 18, borderWidth: 1, borderColor: pal.line }}>
                <T size={26}>🖼️</T>
                <T weight="semibold">De la galería</T>
              </Pressable>
            </View>
          </>
        )}

        <T weight="semibold">{`Mis firmas y huellas (${seals.length})`}</T>
        {seals.length === 0 ? <T size={13} tone="muted">Todavía no hay ninguna.</T> : null}
        {seals.map((s) => (
          <Glass key={s.id} raised style={{ borderRadius: 18, padding: 12, gap: 8 }}>
            <View style={{ ...checker, height: 90, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={{ uri: `file://${s.path}` }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
            </View>
            <TextInput value={s.name} onChangeText={(t) => rename(s.id, t)} accessibilityLabel="Nombre" style={{ color: pal.text, fontFamily: fonts.uiBold, paddingVertical: 2 }} />
            <T size={11} tone="muted">{`${s.kind === 'firma' ? 'Firma' : 'Huella'} · PNG transparente`}</T>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Guardar el PNG" soft onPress={() => exportPng(s.path, s.name)} />
              <Chip
                label="Borrar"
                soft
                onPress={() =>
                  Alert.alert('¿Borrar?', `«${s.name}» se elimina de este teléfono.`, [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Borrar',
                      style: 'destructive',
                      onPress: () => {
                        try {
                          new File(`file://${s.path}`).delete();
                        } catch {
                          // ya no estaba
                        }
                        remove(s.id);
                      },
                    },
                  ])
                }
              />
            </View>
          </Glass>
        ))}
      </ScrollView>
    </Screen>
  );
}
