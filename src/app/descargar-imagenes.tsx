import { saveImageToGallery } from '@pyrohorns/llama';
import { Directory, File, Paths } from 'expo-file-system';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { ImageViewer } from '@/components/image-viewer';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { extensionFor, extractImageUrls, fileNameFor, MAX_IMAGE_BYTES, normalizePageUrl } from '@/lib/imagenes-web';
import { errorSummary } from '@/lib/log';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

/** Descarga masiva: baja todas las imágenes que una página trae en su HTML y las guarda en la galería. */
export default function DescargarImagenes() {
  const pal = usePalette();
  const [input, setInput] = useState('');
  const [page, setPage] = useState<string | null>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState('');
  const [view, setView] = useState<string | null>(null);
  const cancel = useRef(false);
  const box = { color: pal.text, fontFamily: fonts.ui, fontSize: 15, backgroundColor: pal.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 };

  const search = async () => {
    const target = normalizePageUrl(input);
    if (!target) return Alert.alert('Dirección no válida', 'Escribe algo como ejemplo.com/galeria.');
    setBusy('Buscando imágenes…');
    setUrls([]);
    try {
      const res = await fetch(target, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' } });
      if (!res.ok) throw new Error(`La página respondió ${res.status}.`);
      const type = res.headers.get('content-type') ?? '';
      const found = /^image\//i.test(type) ? [target] : extractImageUrls(await res.text(), res.url || target);
      setPage(target);
      setUrls(found);
      setPicked(new Set(found));
      if (!found.length) Alert.alert('Sin imágenes', 'El HTML de la página no trae imágenes. Si las carga con JavaScript, esta forma no las ve.');
    } catch (e) {
      Alert.alert('No se pudo abrir la página', errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  const download = async () => {
    if (!page) return;
    const chosen = urls.filter((u) => picked.has(u));
    if (!chosen.length) return Alert.alert('Nada elegido', 'Marca al menos una imagen.');
    const host = new URL(page).hostname;
    const dir = new Directory(Paths.cache, 'descarga-web');
    if (!dir.exists) dir.create({ intermediates: true });
    const end = keepWorking('Descargando imágenes', '/descargar-imagenes');
    cancel.current = false;
    let ok = 0;
    let failed = 0;
    let next = 0;
    const worker = async () => {
      while (!cancel.current) {
        const i = next++;
        if (i >= chosen.length) return;
        const url = chosen[i]!;
        try {
          const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: page, Accept: 'image/*,*/*' } });
          if (!res.ok) throw new Error(String(res.status));
          const type = res.headers.get('content-type') ?? '';
          if (type && !/^image\//i.test(type)) throw new Error('no es imagen');
          const buf = await res.arrayBuffer();
          if (buf.byteLength > MAX_IMAGE_BYTES || buf.byteLength < 200) throw new Error('tamaño');
          const file = new File(dir, fileNameFor(url, i, extensionFor(type, url), host));
          if (file.exists) file.delete();
          file.create();
          file.write(new Uint8Array(buf));
          await saveImageToGallery(file.uri.replace(/^file:\/\//, ''));
          file.delete();
          ok++;
        } catch {
          failed++;
        }
        setProgress(`${ok + failed} de ${chosen.length} · ${ok} guardadas${failed ? ` · ${failed} fallaron` : ''}`);
      }
    };
    setBusy('Descargando…');
    try {
      await Promise.all([worker(), worker(), worker(), worker()]);
    } finally {
      setBusy(null);
      end({ text: `${ok} imágenes guardadas` });
    }
    Alert.alert(cancel.current ? 'Detenido' : 'Listo', `${ok} guardadas en la galería${failed ? ` y ${failed} que no se pudieron bajar (la página las protege o ya no existen)` : ''}.`);
  };

  const toggle = (u: string) => setPicked((p) => { const n = new Set(p); if (n.has(u)) n.delete(u); else n.add(u); return n; });

  return (
    <Screen keyboard>
      <BackHeader title="Descargar imágenes" subtitle="Todas las de una página, de una vez" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={12} tone="muted">
            Pega la dirección de una página: la app busca las imágenes que trae (fotos, miniaturas a su mayor tamaño, fondos y enlaces a imágenes), las ves y bajas las que marques a la galería.
            Solo ve lo que está en el HTML; lo que la página carga después con JavaScript, o detrás de un inicio de sesión, no aparece. Respeta los derechos de autor de lo que bajes.
          </T>
        </Glass>
        <TextInput value={input} onChangeText={setInput} placeholder="ejemplo.com/galeria" placeholderTextColor={pal.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={box} accessibilityLabel="Dirección de la página" onSubmitEditing={() => void search()} />
        <Pill label={busy && !urls.length ? busy : 'Buscar imágenes'} onPress={() => { if (!busy) void search(); }} />

        {urls.length ? (
          <>
            <T size={13} weight="semibold">{`${picked.size} de ${urls.length} marcadas`}</T>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pressable onPress={() => setPicked(new Set(urls))} accessibilityRole="button"><T size={12} tone="muted">Marcar todas</T></Pressable>
              <Pressable onPress={() => setPicked(new Set())} accessibilityRole="button"><T size={12} tone="muted">Quitar todas</T></Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {urls.map((u) => (
                <View key={u} style={{ width: 96, height: 96 }}>
                  <Pressable onPress={() => setView(u)} accessibilityRole="imagebutton" accessibilityLabel="Ver imagen">
                    <Image source={{ uri: u, headers: { Referer: page ?? '' } }} style={{ width: 96, height: 96, borderRadius: 10, backgroundColor: pal.surface, opacity: picked.has(u) ? 1 : 0.35 }} />
                  </Pressable>
                  <Pressable onPress={() => toggle(u)} hitSlop={6} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(u) }} style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: picked.has(u) ? pal.ink : 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                    <T size={13} weight="bold">{picked.has(u) ? '✓' : ''}</T>
                  </Pressable>
                </View>
              ))}
            </View>
            <Pill label={busy ? busy : `Descargar ${picked.size}`} onPress={() => { if (!busy) void download(); }} />
            {busy ? <Pill small label="Detener" onPress={() => { cancel.current = true; }} /> : null}
            {progress ? <T size={12} tone="muted">{progress}</T> : null}
          </>
        ) : null}
      </ScrollView>
      {view ? <ImageViewer url={view} alt="Imagen de la página" onClose={() => setView(null)} /> : null}
    </Screen>
  );
}
