import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Directory, File, Paths } from 'expo-file-system';
import { makeDirectoryAsync as legacyMkdir } from 'expo-file-system/legacy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { hasAllFilesAccess, ocrImage, scanCompose, scanDetect, scanPdf, scanProcess, scanStamps, shareFile } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { ImportBar } from '@/components/import-bar';
import { TiraDeslizable } from '@/components/tira-deslizable';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { MALLA } from '@/data/ciber';
import { FILTERS, LOUPE_SIZE, MODES, clampCorners, fit, fromView, loupeImage, loupePlace, modeOf, ocrNotice, orderCorners, pdfName, plainUri as plain, planSheets, searchPages, textsByPage, toView, validQuad, wholePhoto, type FilterId, type ModeId, type Sheet } from '@/lib/escaner';
import { errorSummary } from '@/lib/log';
import { lostSeals, moveStamp, newStamp, resizeStamp, toNative, type Stamp } from '@/lib/sellos';
import { useSellos } from '@/store/sellos';
import { addMaterial } from '@/lib/materia-import';
import { dataDir, installOcr, ocrInstalled } from '@/lib/ocr';
import { uid, useChat } from '@/store/chat';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { Spinner } from '@/components/spinner';

interface Page {
  id: string;
  src: string;
  w: number;
  h: number;
  corners: number[];
  filter: FilterId;
  rotate: number;
  mode: ModeId;
  /** En identificaciones: 'frente' o 'reverso' (van juntas en una hoja). */
  side?: 'frente' | 'reverso';
  /** Vista chica de lo ya limpio. */
  thumb?: string;
  text?: string;
  /** Firmas y huellas pegadas sobre el resultado. */
  stamps?: Stamp[];
}

/** La página ya limpia (y, si lleva, con sus firmas y huellas pegadas). */
async function render(p: Page, out: string, maxSide: number) {
  const r = await scanProcess(plain(p.src), p.corners, p.filter, p.rotate, out, maxSide);
  if (p.stamps?.length) await scanStamps(out, toNative(p.stamps), out);
  return r;
}

const work = () => {
  const dir = new Directory(Paths.cache, 'escaner');
  dir.create({ idempotent: true, intermediates: true });
  return dir.uri.replace(/^file:\/\//, '').replace(/\/$/, '');
};

/** Escáner de documentos: foto → esquinas del papel (se ajustan con el dedo) → filtro → PDF con texto para buscar. */
export default function Escaner() {
  const pal = usePalette();
  const [mode, setMode] = useState<ModeId>('documento');
  const [pages, setPages] = useState<Page[]>([]);
  const [editing, setEditing] = useState<Page | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [frac, setFrac] = useState<number | null>(null);
  /** Dice qué está haciendo y, si se sabe, cuánto lleva (0 a 1). */
  const say = (text: string, fraction: number | null = null) => {
    setBusy(text);
    setFrac(fraction);
  };
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [library, setLibrary] = useState('');
  const [saved, setSaved] = useState<{ path: string; name: string; shared: boolean } | null>(null);
  const m = modeOf(mode);

  const fail = (e: unknown) => Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));

  /** Una foto nueva: se buscan las esquinas del papel y se abre el editor. */
  const addPhoto = useCallback(
    async (uri: string, side?: 'frente' | 'reverso') => {
      const d = await scanDetect(uri, modeOf(mode).minArea);
      const page: Page = { id: uid(), src: uri, w: d.w, h: d.h, corners: d.found ? d.corners : wholePhoto(d.w, d.h), filter: modeOf(mode).filter, rotate: 0, mode, ...(side ? { side } : {}) };
      return { page, found: d.found };
    },
    [mode],
  );

  const capture = async (source: 'camera' | 'galeria', side?: 'frente' | 'reverso') => {
    try {
      if (source === 'camera') {
        const allowed = await ImagePicker.requestCameraPermissionsAsync();
        if (!allowed.granted) return Alert.alert('Sin permiso de cámara', 'Actívalo en los ajustes del teléfono.');
      }
      const shot = source === 'camera' ? await ImagePicker.launchCameraAsync({ quality: 1 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: m.sides === 1 });
      if (shot.canceled || !shot.assets.length) return;
      say('Buscando el papel…');
      if (shot.assets.length > 1) {
        const list: Page[] = [];
        for (const a of shot.assets) list.push((await addPhoto(a.uri)).page);
        setPages((p) => [...p, ...list]);
      } else {
        const { page, found } = await addPhoto(shot.assets[0]!.uri, m.sides === 2 ? (side ?? (pages.some((p) => p.side === 'frente' && !pages.some((q) => q.side === 'reverso')) ? 'reverso' : 'frente')) : undefined);
        setIsNew(true);
        setEditing(page);
        if (!found) Alert.alert('No vi el borde del papel', 'Ajusta las cuatro esquinas con el dedo, o usa una mesa que contraste con el papel.');
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const accept = async (page: Page) => {
    say('Guardando la página…');
    try {
      const thumb = `${work()}/mini-${page.id}.jpg`;
      await render(page, thumb, 420);
      const done = { ...page, thumb: `file://${thumb}`, text: undefined };
      setPages((list) => (list.some((p) => p.id === page.id) ? list.map((p) => (p.id === page.id ? done : p)) : [...list, done]));
      setEditing(null);
      // Identificación: después del frente se pide el reverso.
      if (isNew && page.mode === 'identificacion' && page.side === 'frente' && !pages.some((p) => p.side === 'reverso')) {
        Alert.alert('Falta el reverso', '¿Lo escaneas ahora?', [
          { text: 'Solo el frente', style: 'cancel' },
          { text: 'Tomar el reverso', onPress: () => void capture('camera', 'reverso') },
        ]);
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  /**
   * Las hojas del PDF ya limpias en tamaño completo (`planSheets`): cada frente se junta con su reverso en una hoja; las caras sin pareja y las
   * demás páginas van sueltas. Ninguna página se pierde.
   */
  const finals = async (): Promise<{ sheets: Sheet[]; paths: string[] }> => {
    const rendered = new Map<string, string>();
    for (const [i, p] of pages.entries()) {
      say(`Preparando la página ${i + 1} de ${pages.length}…`, i / pages.length);
      const path = `${work()}/final-${p.id}.jpg`;
      await render(p, path, 2400);
      rendered.set(p.id, path);
    }
    const sheets = planSheets(pages);
    const paths: string[] = [];
    for (const s of sheets) {
      if (s.pages.length === 2) {
        say('Juntando frente y reverso…');
        const sheet = `${work()}/hoja-${s.pages[0]}.jpg`;
        await scanCompose(rendered.get(s.pages[0]!)!, rendered.get(s.pages[1]!)!, sheet);
        paths.push(sheet);
      } else paths.push(rendered.get(s.pages[0]!)!);
    }
    return { sheets, paths };
  };

  /** El texto de cada hoja. Si el lector no se puede instalar o falla en una hoja, sigue sin texto y lo cuenta (no lo calla). */
  const readText = async (paths: string[]): Promise<{ texts: string[]; failed: number; unavailable: string | null }> => {
    if (!ocrInstalled()) {
      say('Instalando el lector de texto (una sola vez)…');
      try {
        await installOcr();
      } catch (e) {
        return { texts: paths.map(() => ''), failed: 0, unavailable: e instanceof Error ? e.message : errorSummary(e) };
      }
    }
    const texts: string[] = [];
    let failed = 0;
    for (const [i, path] of paths.entries()) {
      say(`Leyendo el texto de la hoja ${i + 1} de ${paths.length}…`, i / paths.length);
      try {
        texts.push((await ocrImage(`file://${path}`, dataDir(), 'spa')).text);
      } catch {
        failed++;
        texts.push('');
      }
    }
    return { texts, failed, unavailable: null };
  };

  const applyTexts = (sheets: Sheet[], texts: string[]) => {
    const byId = textsByPage(sheets, texts);
    setPages((ps) => ps.map((p) => (byId.has(p.id) ? { ...p, text: byId.get(p.id) } : p)));
  };

  const exportPdf = async () => {
    if (!pages.length || busy) return;
    try {
      const { sheets, paths } = await finals();
      // El PDF se guarda aunque el lector de texto falle: solo queda sin texto buscable (y se avisa).
      const read = await readText(paths);
      say('Armando el PDF…');
      const name = pdfName(new Date());
      const shared = hasAllFilesAccess();
      const dir = shared ? '/storage/emulated/0/Documents/PyroHorns/Escaneos' : plain(new Directory(Paths.document, 'escaneos').uri).replace(/\/$/, '');
      await legacyMkdir(`file://${dir}`, { intermediates: true });
      const out = `${dir}/${name}`;
      await scanPdf(paths, read.texts, out);
      applyTexts(sheets, read.texts);
      setSaved({ path: out, name, shared });
      const notice = ocrNotice({ ...read, total: paths.length });
      if (notice) Alert.alert('PDF guardado', notice);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const readAll = async () => {
    if (busy) return;
    try {
      const { sheets, paths } = await finals();
      const read = await readText(paths);
      applyTexts(sheets, read.texts);
      const notice = ocrNotice({ ...read, total: paths.length });
      if (notice) Alert.alert('Texto incompleto', notice);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const sharePdf = () => {
    if (!saved) return;
    void shareFile(saved.path, 'application/pdf').catch(fail);
  };

  const toNote = () => {
    const text = pages.map((p) => p.text ?? '').filter(Boolean).join('\n\n');
    if (!text.trim()) return Alert.alert('Sin texto', 'Toca «Leer el texto» primero.');
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `Escaneo ${new Date().toLocaleDateString('es-CL')}`, text, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Nota creada', 'El texto reconocido quedó en tus notas.');
  };

  const toLibrary = async () => {
    if (!saved || !library.trim()) return Alert.alert('Asignatura', 'Escribe a qué asignatura o cuaderno lo mandas.');
    try {
      say('Agregando al material…');
      const info = new File(`file://${saved.path}`);
      const r = await addMaterial(library.trim(), [{ name: saved.name, uri: `file://${saved.path}`, source: `escaner:${saved.name}`, stamp: `${info.size ?? 0}` }], setBusy, () => false);
      Alert.alert('Material', r.added ? `Quedó en «${library.trim()}», listo para estudiar y preguntarle.` : r.same ? 'Ya estaba.' : 'No se pudo leer el PDF.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const libraries = useMemo(() => [...new Set([...useChat.getState().docs.map((d) => d.library).filter((l): l is string => !!l), ...MALLA.flatMap((b) => b.subjects.map((s) => s.name))])], []);
  const suggestions = library.trim() && !libraries.includes(library.trim()) ? libraries.filter((l) => l.toLowerCase().includes(library.trim().toLowerCase())).slice(0, 4) : [];
  const hits = useMemo(() => searchPages(pages.map((p) => p.text ?? ''), query), [pages, query]);

  if (editing) return <Editor page={editing} onChange={setEditing} onAccept={() => void accept(editing)} onCancel={() => setEditing(null)} busy={busy} isNew={isNew} />;

  return (
    <Screen keyboard>
      <BackHeader title="Escáner" subtitle="Documentos, identificaciones y recibos" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {/* P097: manda «escanear un documento»: tipo, botón grande y galería en una sola tarjeta. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>{pages.length ? 'AÑADIR OTRA PÁGINA' : 'ESCANEAR UN DOCUMENTO'}</T>
          <TiraDeslizable>
            {MODES.map((x) => (
              <Chip key={x.id} label={`${x.emoji} ${x.label}`} soft={mode !== x.id} onPress={() => setMode(x.id)} />
            ))}
          </TiraDeslizable>
          <T size={12} tone="muted">{m.hint}</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pill primary label={pages.length ? '📷 Otra página' : '📷 Escanear'} onPress={() => void capture('camera')} />
            <Pill label="🖼️ Galería" onPress={() => void capture('galeria')} />
          </View>
        </Glass>
        {busy ? <ImportBar text={busy} fraction={frac} /> : null}

        {pages.length ? (
          <>
            <T weight="semibold">{`Páginas (${pages.length})`}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {pages.map((p, i) => (
                <View key={p.id} style={{ width: '31%', gap: 4 }}>
                  <Pressable hitSlop={8} onPress={() => (setIsNew(false), setEditing(p))} accessibilityRole="button" accessibilityLabel={`Editar la página ${i + 1}`} style={{ aspectRatio: 0.72, borderRadius: 10, borderWidth: 1, borderColor: pal.line, overflow: 'hidden', backgroundColor: pal.surface }}>
                    {p.thumb ? <Image source={{ uri: p.thumb }} resizeMode="contain" style={{ flex: 1 }} /> : <Image source={{ uri: p.src }} resizeMode="contain" style={{ flex: 1 }} />}
                  </Pressable>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <T size={11} tone="muted">{`${i + 1}${p.side ? ` · ${p.side}` : ''}`}</T>
                    <Pressable onPress={() => setPages((l) => l.filter((x) => x.id !== p.id))} accessibilityRole="button" accessibilityLabel={`Quitar la página ${i + 1}`} hitSlop={8}>
                      <T size={13} tone="muted">🗑</T>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>

            <TiraDeslizable gap={8}>
              <Chip label="📄 Guardar PDF" onPress={() => void exportPdf()} />
              <Chip label="🔎 Leer el texto" soft onPress={() => void readAll()} />
              <Chip label="📝 Texto a una nota" soft onPress={toNote} />
              <Chip label="Vaciar" soft onPress={() => Alert.alert('¿Quitar todas las páginas?', 'No se borra ningún PDF ya guardado.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: () => setPages([]) }])} />
            </TiraDeslizable>

            <T weight="semibold">Buscar palabras</T>
            <TextInput value={query} onChangeText={setQuery} onFocus={() => setSearching(true)} placeholder={pages.some((p) => p.text) ? 'Palabras que buscas en tus páginas' : 'Primero toca «Leer el texto»'} placeholderTextColor={pal.muted} accessibilityLabel="Buscar palabras en las páginas" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: pal.text, fontFamily: fonts.ui }} />
            {query.trim() && searching ? (
              hits.length ? (
                hits.map((h) => (
                  <Pressable hitSlop={8} key={h.page} onPress={() => (setIsNew(false), setEditing(pages[h.page]!))} accessibilityRole="button" style={{ borderRadius: 12, borderWidth: 1, borderColor: pal.line, padding: 10, gap: 2 }}>
                    <T size={12} weight="semibold">{`Página ${h.page + 1} · ${h.count} ${h.count === 1 ? 'coincidencia' : 'coincidencias'}`}</T>
                    <T size={12} tone="muted" numberOfLines={3}>{h.snippet}</T>
                  </Pressable>
                ))
              ) : (
                <T size={12} tone="muted">{pages.some((p) => p.text) ? 'Ninguna página tiene esas palabras.' : 'Aún no se leyó el texto de las páginas.'}</T>
              )
            ) : null}
          </>
        ) : (
          <T size={12} tone="muted">Con buena luz. La app busca el borde sola; si se equivoca, lo ajustas con el dedo.</T>
        )}

        {saved ? (
          <Glass raised style={{ borderRadius: 20, padding: 14, gap: 8 }}>
            <T weight="semibold">✓ PDF guardado</T>
            <T size={12} tone="muted" selectable>{saved.path}</T>
            <T size={12} tone="muted">{saved.shared ? 'Está en Documentos → PyroHorns → Escaneos (Archivos del teléfono). Si lo mandas a una asignatura, queda para estudiar y preguntarle.' : 'Quedó en la carpeta privada de la app (sin «Acceso a todos los archivos» no se puede guardar en Documentos): usa «Compartir» para mandarlo o guardarlo donde quieras. Si lo mandas a una asignatura, queda para estudiar y preguntarle.'}</T>
            <TextInput value={library} onChangeText={setLibrary} placeholder="Asignatura o cuaderno (por ejemplo, Redes 1)" placeholderTextColor={pal.muted} accessibilityLabel="Asignatura o cuaderno" style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: pal.text, fontFamily: fonts.ui }} />
            {suggestions.map((s) => (
              <Chip key={s} label={s} soft onPress={() => setLibrary(s)} />
            ))}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="📚 Agregar al material" onPress={() => void toLibrary()} />
              <Chip label="📤 Compartir" soft onPress={sharePdf} />
              <Chip label="📁 Abrir Archivos" soft onPress={() => router.push('/files')} />
            </View>
          </Glass>
        ) : null}
        <Pressable onPress={() => router.push('/sellos')} accessibilityRole="button" accessibilityLabel="Mis firmas y huellas">
          <Glass style={{ borderRadius: 18, paddingHorizontal: 14, minHeight: 48, flexDirection: 'row', alignItems: 'center' }}>
            <T weight="bold" size={13} style={{ flex: 1 }}>✍️ Mis firmas y huellas</T>
            <T tone="muted">›</T>
          </Glass>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

/** La lupa: un círculo con la foto ampliada alrededor de la esquina que se arrastra, con el contorno del papel encima. */
function Loupe({ page, f, view, index, box }: { page: Page; f: { scale: number; ox: number; oy: number }; view: number[]; index: number; box: { w: number; h: number } }) {
  const vx = view[index * 2]!;
  const vy = view[index * 2 + 1]!;
  const place = loupePlace(vx, vy, box);
  const cx = page.corners[index * 2]!;
  const cy = page.corners[index * 2 + 1]!;
  const img = loupeImage([cx, cy], page.w, page.h, f.scale);
  const pts = [0, 1, 2, 3].map((n) => `${LOUPE_SIZE / 2 + (page.corners[n * 2]! - cx) * img.k},${LOUPE_SIZE / 2 + (page.corners[n * 2 + 1]! - cy) * img.k}`).join(' ');
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: place.left, top: place.top, width: LOUPE_SIZE, height: LOUPE_SIZE, borderRadius: LOUPE_SIZE / 2, overflow: 'hidden', borderWidth: 3, borderColor: '#fff', backgroundColor: '#000', boxShadow: '0 6px 20px rgba(0,0,0,0.6)' } as object}>
      <Image source={{ uri: page.src }} resizeMode="stretch" style={{ position: 'absolute', left: img.left, top: img.top, width: img.width, height: img.height }} />
      <Svg width={LOUPE_SIZE} height={LOUPE_SIZE} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Polygon points={pts} fill="rgba(0,209,255,0.12)" stroke="#00D1FF" strokeWidth={2} />
      </Svg>
      <View style={{ position: 'absolute', left: LOUPE_SIZE / 2 - 9, top: LOUPE_SIZE / 2 - 1, width: 18, height: 2, backgroundColor: '#fff' }} />
      <View style={{ position: 'absolute', left: LOUPE_SIZE / 2 - 1, top: LOUPE_SIZE / 2 - 9, width: 2, height: 18, backgroundColor: '#fff' }} />
    </View>
  );
}

/** El editor de una página: esquinas que se arrastran, filtros y giro. */
function Editor({ page, onChange, onAccept, onCancel, busy, isNew }: { page: Page; onChange: (p: Page) => void; onAccept: () => void; onCancel: () => void; busy: string | null; isNew: boolean }) {
  const pal = usePalette();
  const [tab, setTab] = useState<'esquinas' | 'resultado'>('esquinas');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [preview, setPreview] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [signing, setSigning] = useState(false);
  const [sel, setSel] = useState(0);
  /** Esquina que se está arrastrando: la lupa enseña dónde va quedando. */
  const [dragging, setDragging] = useState<number | null>(null);
  const allSeals = useSellos((s) => s.seals);
  // Las firmas sin imagen (perdida tras restaurar una copia) no se ofrecen: el procesador nativo fallaría al pegarlas.
  const seals = useMemo(() => {
    const lost = lostSeals(allSeals, (p) => new File(`file://${p}`).exists);
    return allSeals.filter((x) => !lost.has(x.id));
  }, [allSeals]);
  const rev = useRef(0);
  const f = box.w ? fit(page.w, page.h, box.w, box.h) : { scale: 1, ox: 0, oy: 0 };
  const view = toView(page.corners, f);
  const live = useRef({ page, f });
  live.current = { page, f };

  // Vista previa del resultado (rápida: 1000 px): se rehace al cambiar esquinas, filtro o giro.
  useEffect(() => {
    if (tab !== 'resultado' || !validQuad(page.corners, page.w, page.h)) return;
    const mine = ++rev.current;
    setWorking(true);
    const timer = setTimeout(() => {
      scanProcess(plain(page.src), page.corners, page.filter, page.rotate, `${work()}/vista-${page.id}-${mine}.jpg`, 1000).then(
        (r) => {
          if (mine === rev.current) {
            setPreview(`file://${r.path}`);
            setSize({ w: r.w, h: r.h });
          }
        },
        () => {},
      ).finally(() => mine === rev.current && setWorking(false));
    }, 120);
    return () => clearTimeout(timer);
  }, [tab, page.corners, page.filter, page.rotate, page.src, page.id, page.w, page.h]);

  // Cada esquina se arrastra con el dedo: se parte de donde estaba y se suma lo que se movió el dedo.
  const start = useRef<[number, number]>([0, 0]);
  const handles = useMemo(
    () =>
      [0, 1, 2, 3].map((i) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: () => {
            const { page: p, f: fit_ } = live.current;
            const v = toView(p.corners, fit_);
            start.current = [v[i * 2]!, v[i * 2 + 1]!];
            setDragging(i);
          },
          onPanResponderRelease: () => setDragging(null),
          onPanResponderTerminate: () => setDragging(null),
          onPanResponderMove: (_e, g) => {
            const { page: p, f: fit_ } = live.current;
            const [x, y] = fromView(start.current[0] + g.dx, start.current[1] + g.dy, fit_);
            const next = [...p.corners];
            next[i * 2] = x;
            next[i * 2 + 1] = y;
            onChange({ ...p, corners: clampCorners(next, p.w, p.h) });
          },
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Cada firma o huella pegada se arrastra con el dedo (hasta 6 por página); lo que se mueve se mide en fracciones de la página.
  const stampStart = useRef<Stamp | null>(null);
  const stampDrag = useMemo(
    () =>
      [0, 1, 2, 3, 4, 5].map((i) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: () => {
            setSel(i);
            stampStart.current = live.current.page.stamps?.[i] ?? null;
          },
          onPanResponderMove: (_e, g) => {
            const { page: p, f: fit_ } = live.current;
            const base = stampStart.current;
            const dims = sizeRef.current;
            if (!base || !dims || !p.stamps) return;
            const next = [...p.stamps];
            next[i] = moveStamp(base, g.dx / (dims.w * fit_.scale), g.dy / (dims.h * fit_.scale));
            onChange({ ...p, stamps: next });
          },
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const addStamp = (seal: (typeof seals)[number]) => {
    const list = [...(page.stamps ?? [])];
    if (list.length >= 6) return Alert.alert('Son muchas', 'Una página admite hasta 6 firmas y huellas.');
    list.push(newStamp(seal, 0.5, 0.5 + 0.06 * list.length));
    onChange({ ...page, stamps: list });
    setSel(list.length - 1);
  };
  const detectAgain = async () => {
    const d = await scanDetect(plain(page.src), modeOf(page.mode).minArea).catch(() => null);
    if (d) onChange({ ...page, corners: d.found ? d.corners : wholePhoto(d.w, d.h) });
  };

  return (
    <Screen keyboard>
      <BackHeader title={isNew ? 'Nueva página' : 'Editar página'} subtitle={page.side ? `Identificación · ${page.side}` : modeOf(page.mode).label} />
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 6 }}>
        <Chip label="Esquinas" soft={tab !== 'esquinas'} onPress={() => setTab('esquinas')} />
        <Chip label="Resultado" soft={tab !== 'resultado'} onPress={() => setTab('resultado')} />
      </View>
      <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ flex: 1, backgroundColor: '#111' }}>
        {tab === 'esquinas' ? (
          <>
            <Image source={{ uri: page.src }} resizeMode="contain" style={{ position: 'absolute', left: 0, top: 0, width: box.w, height: box.h }} />
            {box.w ? (
              <Svg width={box.w} height={box.h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
                <Polygon points={`${view[0]},${view[1]} ${view[2]},${view[3]} ${view[4]},${view[5]} ${view[6]},${view[7]}`} fill="rgba(0,209,255,0.16)" stroke="#00D1FF" strokeWidth={3} />
              </Svg>
            ) : null}
            {box.w
              ? [0, 1, 2, 3].map((i) => (
                  <View key={i} {...handles[i]!.panHandlers} style={{ position: 'absolute', left: view[i * 2]! - 24, top: view[i * 2 + 1]! - 24, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#00D1FF', borderWidth: 3, borderColor: '#fff' }} />
                  </View>
                ))
              : null}
            {box.w && dragging !== null ? <Loupe page={page} f={f} view={view} index={dragging} box={box} /> : null}
          </>
        ) : preview ? (
          <>
            <Image source={{ uri: preview }} resizeMode="contain" style={{ flex: 1 }} />
            {size && box.w
              ? (page.stamps ?? []).map((st, i) => {
                  const pf = fit(size.w, size.h, box.w, box.h);
                  const width = st.w * size.w * pf.scale;
                  const height = width * st.aspect;
                  return (
                    <View key={i} {...stampDrag[i]!.panHandlers} style={{ position: 'absolute', left: pf.ox + st.x * size.w * pf.scale - width / 2, top: pf.oy + st.y * size.h * pf.scale - height / 2, width, height, borderWidth: sel === i ? 2 : 0, borderColor: '#00D1FF', borderStyle: 'dashed' }}>
                      <Image source={{ uri: `file://${st.seal}` }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
                    </View>
                  );
                })
              : null}
          </>
        ) : null}
        {tab === 'resultado' && working ? <Spinner style={{ position: 'absolute', alignSelf: 'center', top: 20 }} /> : null}
      </View>
      <View style={{ padding: 10, gap: 8 }}>
        {tab === 'esquinas' ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip label="🔍 Detectar de nuevo" soft onPress={() => void detectAgain()} />
            <Chip label="▢ Toda la foto" soft onPress={() => onChange({ ...page, corners: wholePhoto(page.w, page.h, 0.005) })} />
            <Chip label="Ordenar" soft onPress={() => onChange({ ...page, corners: orderCorners(page.corners) })} />
          </View>
        ) : (
          <>
            <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 12 }} style={{ flexGrow: 0, flexShrink: 0 }}>
              {FILTERS.map((x) => (
                <Chip key={x.id} label={x.label} soft={page.filter !== x.id} onPress={() => onChange({ ...page, filter: x.id })} />
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="↺ Girar" soft onPress={() => onChange({ ...page, rotate: (page.rotate + 270) % 360 })} />
              <Chip label="↻ Girar" soft onPress={() => onChange({ ...page, rotate: (page.rotate + 90) % 360 })} />
              <Chip label="✍ Firmar" soft={!signing} onPress={() => setSigning((v) => !v)} />
            </View>
            {signing ? (
              <View style={{ gap: 6 }}>
                {seals.length === 0 ? <T size={12} tone="muted">Aún no tienes firmas ni huellas guardadas.</T> : null}
                <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 12 }} style={{ flexGrow: 0, flexShrink: 0 }}>
                  {seals.map((x) => (
                    <Chip key={x.id} label={`＋ ${x.name}`} soft onPress={() => addStamp(x)} />
                  ))}
                  <Chip label="Crear una" soft onPress={() => router.push('/sellos')} />
                </ScrollView>
                {page.stamps?.length ? (
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <T size={12} tone="muted">Arrastra el sello sobre la página.</T>
                    <Chip label="－" soft onPress={() => onChange({ ...page, stamps: (page.stamps ?? []).map((st, i) => (i === sel ? resizeStamp(st, 0.85) : st)) })} />
                    <Chip label="＋" soft onPress={() => onChange({ ...page, stamps: (page.stamps ?? []).map((st, i) => (i === sel ? resizeStamp(st, 1.18) : st)) })} />
                    <Chip label="Quitar" soft onPress={() => (onChange({ ...page, stamps: (page.stamps ?? []).filter((_st, i) => i !== sel) }), setSel(0))} />
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={onAccept} disabled={!!busy || !validQuad(page.corners, page.w, page.h)} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 999, backgroundColor: pal.ink, opacity: busy || !validQuad(page.corners, page.w, page.h) ? 0.5 : 1 }}>
            <T weight="semibold" style={{ color: pal.bg }}>{busy ? 'Guardando…' : tab === 'esquinas' ? '✓ Listo' : '✓ Usar este resultado'}</T>
          </Pressable>
          <Pressable onPress={onCancel} accessibilityRole="button" style={{ paddingHorizontal: 18, justifyContent: 'center' }}>
            <T>Descartar</T>
          </Pressable>
        </View>
        {tab === 'esquinas' && !validQuad(page.corners, page.w, page.h) ? <T size={12} tone="error">Las esquinas se cruzan: acomódalas en el orden del papel.</T> : null}
      </View>
    </Screen>
  );
}
