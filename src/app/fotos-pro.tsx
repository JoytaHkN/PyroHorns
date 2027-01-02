import { agentRunning, agentStop } from '@pyrohorns/llama/src/terminal';
import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Image, PanResponder, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { Glass } from '@/components/glass';
import { ImageViewer } from '@/components/image-viewer';
import { Collapsible, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { DescribirFotoSheet } from '@/components/describir-foto-sheet';
import { desktop } from '@/lib/desktop';
import { appIn, appOut, FOTO_TOOLS, iopaintName, isPhoto, MARCA_BUSCA, PHONE_IN, PHONE_OUT, photoName, PICK_TOOLS, toolOf, toolUrl, type FotoTool, type MarcaBusca } from '@/lib/fotos-pro';
import { amigable } from '@/lib/error-amigable';
import { MEJORAR_DEFAULT, MEJORAR_PASOS, type MejorarPaso } from '@/lib/mejorar-fotos';
import { appDir, emptyDir, fotoJobId, fotosFail, fotosHalt, fotosStart, lastResult, photosIn, setFotoResult, useFotosPro, type FotoRun } from '@/store/fotos-pro';
import { useLocalServers } from '@/store/local-servers';

/** Antes y después: arrastra la línea para comparar (la mitad izquierda es el original). */
function BeforeAfter({ before, after }: { before: string; after: string }) {
  const [w, setW] = useState(0);
  const [x, setX] = useState(0.5);
  const start = useRef(0.5);
  const width = useRef(0);
  // El PanResponder se crea una vez: lee la posición de una referencia (con `x` quedaba fija en 0,5 y la línea saltaba al centro).
  const pos = useRef(0.5);
  width.current = w;
  pos.current = x;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => (start.current = pos.current),
      onPanResponderMove: (_e, g) => setX(Math.max(0, Math.min(1, start.current + g.dx / Math.max(width.current, 1)))),
    }),
  ).current;
  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityLabel="Antes y después. Arrastra para comparar"
      style={{ width: '100%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}
    >
      {/* resizeMethod «resize»: Android no dibuja de una vez una foto de muchos megapíxeles (cierra la app). */}
      <Image source={{ uri: after }} resizeMethod="resize" resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} />
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: w * x, overflow: 'hidden' }}>
        <Image source={{ uri: before }} resizeMethod="resize" resizeMode="contain" style={{ width: w, height: '100%' }} />
      </View>
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: w * x - 1, width: 2, backgroundColor: '#fff' }} />
    </View>
  );
}

/** Miniaturas; al tocar una se abre a pantalla completa (guardar en la galería o compartir). */
function Thumbs({ uris, label, onOpen }: { uris: string[]; label: string; onOpen?: (uri: string) => void }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {uris.map((uri) => (
        <Pressable key={uri} disabled={!onOpen} onPress={() => onOpen?.(uri)} accessibilityRole={onOpen ? 'button' : 'image'} accessibilityLabel={label}>
          <Image source={{ uri }} resizeMethod="resize" resizeMode="cover" style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: '#000' }} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

/**
 * Lo que guardó IOPaint («Save»). Llega con el nombre de la foto original y la galería reconoce las fotos por su nombre (devolvería
 * la original en vez de la editada): se renombra con la hora.
 */
function iopaintSaves(): string[] {
  try {
    const dir = appDir(appOut('todo'));
    if (!dir?.exists) return [];
    for (const f of dir.list()) {
      if (f instanceof File && isPhoto(f.name) && !f.name.startsWith('iopaint-')) f.rename(iopaintName(f.name, f.modificationTime ?? Date.now()));
    }
  } catch {
    // Si no se puede renombrar, se muestran igual.
  }
  return photosIn(appOut('todo'));
}

type PickTool = 'marcas' | 'ampliar' | 'mejorar';
const PICK_COPY: Record<PickTool, { run: string; hint: string }> = {
  marcas: { run: 'Quitar las marcas', hint: 'Detecta la marca sola y la rellena. La primera vez descarga los modelos (≈ 2 GB).' },
  ampliar: { run: 'Ampliar', hint: 'Para fotos pequeñas: en el teléfono, de hasta 2048 px por lado; el resultado llega a 4096 px. Una de 640 px tarda ≈ 30 s.' },
  mejorar: {
    run: 'Mejorar',
    hint: 'En el teléfono, una foto de cámara se mejora a 2048 px por lado: con los cuatro pasos tarda ≈ 10 min (sin «Quitar ruido», ≈ 3). Una de 640 px, ≈ 1,5 min.',
  },
};
const ICONO: Record<FotoTool, string> = { todo: '🧽', marcas: '💧', orientacion: '🔄', ampliar: '🔍', mejorar: '✨' };
const isPick = (key: FotoTool): key is PickTool => PICK_TOOLS.includes(key);

/** Quitar marcas de agua, ampliar, mejorar y cambiar la orientación de fotos con herramientas abiertas (en el Linux de la app o en tu PC). */
export default function FotosPro() {
  const { tool, running, status, error, equipo, notes, results } = useFotosPro();
  // P116: al tocar una herramienta su panel se abre abajo, fuera de la vista: se baja hasta él (o hasta el error).
  const scrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (!tool) return;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
    return () => clearTimeout(t);
  }, [tool, error]);
  const [pasos, setPasos] = useState<MejorarPaso[]>(MEJORAR_DEFAULT);
  const [detect, setDetect] = useState<MarcaBusca>('watermark');
  const [open, setOpen] = useState<PickTool | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [viewer, setViewer] = useState<string | null>(null);
  const [describir, setDescribir] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [verDescribir, setVerDescribir] = useState(false);
  const [verInfo, setVerInfo] = useState(false);
  const preparing = useRef(false);
  const shown = useLocalServers((s) => s.shown);

  // Lo guardado desde IOPaint se ve aquí al cerrar su página (y al entrar, lo de antes).
  useEffect(() => {
    if (!shown) setSaved(iopaintSaves());
  }, [shown]);

  /** Con una herramienta en marcha no se lanza otra (y otro toque no la reinicia): se dice por qué. La página ya encendida se vuelve a abrir. */
  const blocked = (key: FotoTool): boolean => {
    const s = useFotosPro.getState();
    if (!s.running && !preparing.current) return false;
    if (s.running && s.tool === key && toolOf(key).serves) useLocalServers.getState().show(fotoJobId(key));
    else if (s.running && s.tool) setNotice(s.tool === key ? `«${toolOf(key).title}» ya está trabajando: mira su avance abajo.` : `Está en marcha «${toolOf(s.tool).title}»: toca «Detener» abajo para empezar otra.`);
    return true;
  };

  const begin = (key: FotoTool, run?: FotoRun) => {
    setNotice('');
    if (!blocked(key)) void fotosStart(key, run);
  };

  /** «Mejorar» sin ningún paso elegido no haría nada (copiaría las fotos tal cual). */
  const noSteps = (key: PickTool): boolean => {
    if (key !== 'mejorar' || pasos.length) return false;
    setNotice('Elige al menos una mejora (por ejemplo «Luz y color»).');
    return true;
  };

  const halt = () => {
    setNotice('');
    fotosHalt();
  };

  /** Al abrir un panel se ve lo último que procesó esa herramienta (sigue en su carpeta aunque hayas salido de la pantalla). */
  const toggle = (key: PickTool) => {
    setNotice('');
    if (open === key) return setOpen(null);
    setPicked([]);
    setOpen(key);
    const s = useFotosPro.getState();
    if (!(s.running && s.tool === key)) setFotoResult(key, lastResult(key));
  };

  // P071 (parte 2): describir una foto con el modelo de visión del reparto (independiente de las herramientas de edición).
  const pickDescribir = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
    if (!r.canceled && r.assets[0]) setDescribir(r.assets[0].uri);
  };

  const pickPhotos = async (key: PickTool) => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: 20 });
    if (r.canceled || !r.assets.length) return;
    setPicked(r.assets.map((a) => a.uri));
    if (!(useFotosPro.getState().running && useFotosPro.getState().tool === key)) setFotoResult(key, null);
  };

  /**
   * Copia las fotos elegidas a la carpeta de la app que ve Debian (`/workspace/fotos-pro/<herramienta>/entrada`, sin pedir
   * «Todo el almacenamiento») y las procesa; al terminar se ven aquí, con el antes y el después si es una sola.
   */
  const runPicked = async (key: PickTool) => {
    setNotice('');
    if (!picked.length || noSteps(key) || blocked(key)) return;
    preparing.current = true;
    try {
      // Un trabajo que quedó de antes (la app se recargó) escribiría en la carpeta que se va a vaciar.
      if (agentRunning(fotoJobId(key))) agentStop(fotoJobId(key));
      const inDir = emptyDir(appIn(key));
      emptyDir(appOut(key));
      const stamp = Date.now();
      await Promise.all(picked.map((uri, i) => new File(uri).copy(new File(inDir, photoName(uri, stamp, i)))));
    } catch (e) {
      fotosFail(key, `No pude preparar las fotos: ${amigable(e).texto}`);
      return;
    } finally {
      preparing.current = false;
    }
    await fotosStart(key, { entrada: appIn(key), salida: appOut(key), ...(key === 'mejorar' ? { pasos } : {}), ...(key === 'marcas' ? { detect } : {}) });
  };

  /** «Toda la carpeta del teléfono»: procesa PHONE_IN y deja el resultado en PHONE_OUT (pide «Todo el almacenamiento»). */
  const runFolder = (key: PickTool) => {
    setNotice('');
    if (!noSteps(key)) begin(key, { entrada: PHONE_IN, salida: PHONE_OUT, ...(key === 'mejorar' ? { pasos } : {}), ...(key === 'marcas' ? { detect } : {}) });
  };

  const result = open ? results[open] : undefined;
  const pair = result && result.before.length === 1 && result.after.length === 1 ? { before: result.before[0]!, after: result.after[0]! } : null;

  return (
    <Screen>
      <BackHeader title="Fotos pro" subtitle="Quitar marcas, ampliar, mejorar y cambiar la orientación" />
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        {/* P097: manda empezar; la privacidad y los tiempos se despliegan aparte. */}
        <Glass raised fire style={{ borderRadius: 26, padding: 16, gap: 8 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>EMPIEZA ELIGIENDO UNA HERRAMIENTA</T>
          <T size={13}>Todo ocurre en tu equipo: tus fotos no salen de ahí. Elige abajo la herramienta y luego tus fotos.</T>
        </Glass>
        <Collapsible title="✨ Describir la foto" open={verDescribir} onToggle={() => setVerDescribir(!verDescribir)}>
          <View style={{ padding: 12, gap: 8 }}>
            <T size={12} tone="muted">Elige una foto y el modelo de visión la describe en español. La foto se lee en el teléfono, no sale a internet. Necesita Debian con OpenCode o Claude Code.</T>
            <View style={{ flexDirection: 'row' }}>
              <Pill label="📷 Elegir una foto" onPress={() => void pickDescribir()} />
            </View>
          </View>
        </Collapsible>
        <Collapsible title="ℹ Requisitos y tiempos" open={verInfo} onToggle={() => setVerInfo(!verInfo)}>
          <View style={{ padding: 12 }}>
            <T size={12} tone="muted">
              La primera vez se descargan las herramientas (varios gigabytes) y cada foto tarda un poco; en un PC con tarjeta gráfica va mucho más rápido.
              {'\n'}
              Cuando quitas una marca o completas los lados de una foto, la app inventa esa parte: queda bien, pero no es la foto original.
            </T>
          </View>
        </Collapsible>
        {desktop ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">En este equipo</T>
            <T size={12} tone="muted">Abre una terminal en la carpeta de PyroHorns y escribe esto (la primera vez instala todo; si el PC tiene tarjeta gráfica NVIDIA, va más rápido):</T>
            {FOTO_TOOLS.map((t) => (
              <T key={t.key} size={12} selectable style={{ fontFamily: 'monospace' }}>{`bash kubuntu/fotos-pro.sh ${t.key}`}</T>
            ))}
            <T size={11} tone="muted">Fotos en ~/FotosPro/entrada y resultados en ~/FotosPro/salida.</T>
          </Glass>
        ) : (
          <>
            <SectionLabel>Herramientas</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
              {FOTO_TOOLS.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => (isPick(t.key) ? toggle(t.key) : begin(t.key, t.key === 'todo' ? { entrada: appIn('todo'), salida: appOut('todo') } : undefined))}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.title}. ${t.what}`}
                  style={{ width: '48.5%', flexGrow: 1 }}
                >
                  <Glass style={{ borderRadius: 20, padding: 13, gap: 6, minHeight: 110 }}>
                    <T size={22}>{ICONO[t.key]}</T>
                    <T size={13} weight="bold" maxScale={1.3}>{t.title}</T>
                    <T size={11} tone="muted" numberOfLines={3} maxScale={1.3}>{t.what}</T>
                  </Glass>
                </Pressable>
              ))}
            </View>
            {notice ? <T size={12} tone="error">{notice}</T> : null}
            {open ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
                <T size={13} weight="semibold">{toolOf(open).title}</T>
                <T size={11} tone="muted">{`${toolOf(open).what}\n${toolOf(open).privacy}`}</T>
                {toolOf(open).tech ? <T size={11} tone="muted">{toolOf(open).tech}</T> : null}
                <T size={11} tone="muted">{PICK_COPY[open].hint}</T>
                {open === 'mejorar' ? (
                  <>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {MEJORAR_PASOS.map((p) => (
                        <Chip
                          key={p.id}
                          label={`${pasos.includes(p.id) ? '✓ ' : ''}${p.label}`}
                          soft={!pasos.includes(p.id)}
                          onPress={() => setPasos((cur) => (cur.includes(p.id) ? cur.filter((x) => x !== p.id) : [...cur, p.id]))}
                        />
                      ))}
                    </View>
                    <T size={11} tone="muted">{MEJORAR_PASOS.filter((p) => pasos.includes(p.id)).map((p) => `${p.label}: ${p.what}`).join('\n')}</T>
                  </>
                ) : null}
                {open === 'marcas' ? (
                  <>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {MARCA_BUSCA.map((m) => (
                        <Chip key={m.id} label={`${detect === m.id ? '✓ ' : ''}${m.label}`} soft={detect !== m.id} onPress={() => setDetect(m.id)} />
                      ))}
                    </View>
                    <T size={11} tone="muted">Qué buscar. Si no borra la marca (o borra otra cosa), prueba «Texto» o «Logo».</T>
                  </>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pill small primary={!picked.length} label={picked.length ? 'Cambiar fotos' : 'Elegir fotos de la galería'} onPress={() => void pickPhotos(open)} />
                  {picked.length ? <Pill small primary label={`${PICK_COPY[open].run} (${picked.length})`} onPress={() => void runPicked(open)} /> : null}
                  <Pill small label="Toda la carpeta del teléfono" onPress={() => runFolder(open)} />
                </View>
                {pair && picked.length <= 1 ? (
                  <BeforeAfter before={pair.before} after={pair.after} />
                ) : picked.length === 1 ? (
                  <Image source={{ uri: picked[0] }} resizeMethod="resize" resizeMode="contain" style={{ width: '100%', height: 220, borderRadius: 14 }} />
                ) : picked.length ? (
                  <Thumbs uris={picked} label="Foto elegida" />
                ) : null}
                {result?.after.length ? (
                  <>
                    <T size={12} weight="semibold">Resultado (toca para guardar o compartir)</T>
                    <Thumbs uris={result.after} label="Foto procesada. Toca para verla, guardarla o compartirla" onOpen={setViewer} />
                  </>
                ) : null}
              </Glass>
            ) : null}
            {saved.length ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                <T size={13} weight="semibold">Guardadas desde el editor</T>
                <T size={11} tone="muted">Toca una para guardarla en la galería o compartirla.</T>
                <Thumbs uris={saved} label="Foto editada en IOPaint. Toca para verla, guardarla o compartirla" onOpen={setViewer} />
              </Glass>
            ) : null}
            <T size={11} tone="muted">{`Las fotos de la galería no piden permisos extra. «Toda la carpeta del teléfono» procesa ${PHONE_IN} (hace falta «Todo el almacenamiento») y deja los resultados en ${PHONE_OUT}.`}</T>
          </>
        )}
        {tool ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">{toolOf(tool).title}</T>
            <T size={11} tone="muted">{`${toolOf(tool).what}\n${toolOf(tool).privacy}`}</T>
            {toolOf(tool).tech ? <T size={11} tone="muted">{toolOf(tool).tech}</T> : null}
            {status ? <T size={12} tone="muted">{status}</T> : null}
            {equipo ? <T size={11} tone="muted">{`Usando: ${equipo}`}</T> : null}
            {tool === 'todo' ? <T size={11} tone="muted">En la página sube tu foto, pinta lo que quieres borrar y toca el disquete («Save»): aparece aquí, en «Guardadas desde el editor».</T> : null}
            {tool === 'orientacion' ? <T size={11} tone="muted">En la página pega tu llave, sube la foto y toca «Download»: queda en la galería, álbum «PyroHorns».</T> : null}
            {notes.map((n) => <T key={n} size={11} tone="muted">{`Aviso: ${n}`}</T>)}
            {error ? <T size={12} tone="error">{error}</T> : null}
            {toolOf(tool).serves && running ? <Pill small label="Ver" onPress={() => useLocalServers.getState().show(fotoJobId(tool))} /> : null}
            <Pill small label={running ? 'Detener' : 'Cerrar'} onPress={halt} />
          </Glass>
        ) : null}
        {tool && running && toolOf(tool).serves ? <T size={10} tone="muted">{`Servidor local ${toolUrl(tool)}`}</T> : null}
      </ScrollView>
      {viewer ? <ImageViewer url={viewer} alt="Foto de Fotos pro" onClose={() => setViewer(null)} /> : null}
      <DescribirFotoSheet uri={describir} onClose={() => setDescribir(null)} />
    </Screen>
  );
}
