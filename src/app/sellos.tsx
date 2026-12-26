import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { makeDirectoryAsync as legacyMkdir, copyAsync as legacyCopy } from 'expo-file-system/legacy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { hasAllFilesAccess, scanSeal } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chip } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { plainUri as plain } from '@/lib/escaner';
import { KINDS, TINTS, leftovers, lostSeals, sealName, validSealName, type Seal, type SealKind } from '@/lib/sellos';
import { errorSummary } from '@/lib/log';
import { uid } from '@/store/chat';
import { useSellos } from '@/store/sellos';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Spinner } from '@/components/spinner';

const folder = () => {
  const dir = new Directory(Paths.document, 'sellos');
  dir.create({ idempotent: true, intermediates: true });
  return dir.uri.replace(/^file:\/\//, '').replace(/\/$/, '');
};

const removeFile = (path: string) => {
  try {
    const f = new File(`file://${path}`);
    if (f.exists) f.delete();
  } catch {
    // ya no estaba
  }
};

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
  /** Los PNG de prueba que creó esta sesión de edición (cada cambio de tinta o sensibilidad hace uno nuevo). */
  const made = useRef<string[]>([]);
  /** Borra los PNG de prueba de la sesión salvo `keep` (el que se guarda o el que se está viendo). */
  const cleanup = (keep: string | null) => {
    const gone = leftovers(made.current, keep);
    for (const p of gone) removeFile(p);
    made.current = made.current.filter((p) => !gone.includes(p));
  };
  const cleanupRef = useRef(cleanup);
  cleanupRef.current = cleanup;
  // Al salir de la pantalla sin guardar no quedan PNG de prueba.
  useEffect(
    () => () => {
      rev.current++; // lo que termine después se borra solo
      cleanupRef.current(null);
    },
    [],
  );

  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

  // Se vuelve a sacar la tinta al cambiar el color o la sensibilidad.
  useEffect(() => {
    if (!src) return;
    const mine = ++rev.current;
    setBusy(true);
    const timer = setTimeout(() => {
      const out = `${folder()}/${draft.current}-${mine}.png`;
      made.current.push(out);
      scanSeal(plain(src), tint, sens, out)
        .then((r) => {
          if (mine !== rev.current) return removeFile(r.path);
          setPreview(r);
          // La vista anterior ya no se ve: se borra (solo las de esta sesión).
          cleanupRef.current(r.path);
        })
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
      cleanup(null);
      draft.current = uid();
      setPreview(null);
      setName(sealName(kind, seals));
      setSrc(shot.assets[0].uri);
    } catch (e) {
      fail(e);
    }
  };

  /** Descartar: se borran todos los intentos de esta sesión, también el que se estaba viendo. */
  const discard = () => {
    rev.current++;
    cleanup(null);
    setSrc(null);
    setPreview(null);
    setBusy(false);
  };

  const save = () => {
    if (!preview) return;
    add({ id: draft.current, name: name.trim() || sealName(kind, seals), kind, path: preview.path, w: preview.w, h: preview.h, at: Date.now() });
    // Se conserva solo el guardado.
    cleanup(preview.path);
    made.current = [];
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

  // Firmas cuya imagen no está (por ejemplo, tras restaurar una copia: los PNG no viajan en ella).
  const lost = useMemo(() => lostSeals(seals, (p) => new File(`file://${p}`).exists), [seals]);

  const checker = { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: pal.line, overflow: 'hidden' as const };

  return (
    <Screen keyboard>
      <BackHeader title="Firmas y huellas" subtitle="Tuyas, sin fondo, para tus documentos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {src ? (
          <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
            <T weight="semibold">{KINDS.find((k) => k.id === kind)!.label}: vista con fondo blanco</T>
            <View style={{ ...checker, height: 220, alignItems: 'center', justifyContent: 'center' }}>
              {preview ? <Image source={{ uri: `file://${preview.path}` }} resizeMode="contain" style={{ width: '100%', height: '100%' }} /> : <Spinner />}
              {busy && preview ? <Spinner style={{ position: 'absolute', top: 8, right: 8 }} /> : null}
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
              <Pressable onPress={discard} accessibilityRole="button" style={{ paddingHorizontal: 16, justifyContent: 'center' }}>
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
              {lost.has(s.id) ? (
                <T size={12} style={{ color: '#555', textAlign: 'center', paddingHorizontal: 12 }}>Imagen perdida: el PNG no está en este teléfono (las imágenes no viajan en las copias de seguridad). Bórrala y vuelve a crearla.</T>
              ) : (
                <Image source={{ uri: `file://${s.path}` }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
              )}
            </View>
            <SealName seal={s} onCommit={(n) => rename(s.id, n)} />
            <T size={11} tone="muted">{`${s.kind === 'firma' ? 'Firma' : 'Huella'} · ${lost.has(s.id) ? 'imagen perdida' : 'PNG transparente'}`}</T>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {lost.has(s.id) ? null : <Chip label="Guardar el PNG" soft onPress={() => exportPng(s.path, s.name)} />}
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
                        removeFile(s.path);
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

/** El nombre de una firma: se edita libre y se guarda al terminar (no en cada tecla); vacío no vale y vuelve al anterior. */
function SealName({ seal, onCommit }: { seal: Seal; onCommit: (name: string) => void }) {
  const pal = usePalette();
  const [text, setText] = useState(seal.name);
  useEffect(() => setText(seal.name), [seal.name]);
  const commit = () => {
    const next = validSealName(text, seal.name);
    setText(next);
    if (next !== seal.name) onCommit(next);
  };
  return <TextInput value={text} onChangeText={setText} onEndEditing={commit} onBlur={commit} onSubmitEditing={commit} returnKeyType="done" accessibilityLabel="Nombre" style={{ color: pal.text, fontFamily: fonts.uiBold, paddingVertical: 2 }} />;
}
