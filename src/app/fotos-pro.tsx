import { addAgentListener, agentRunning, agentStart, agentStop, linuxState } from '@pyrohorns/llama/src/terminal';
import { COLOR_ERROR } from '@/theme/tokens';
import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File } from 'expo-file-system';
import { Image, PanResponder, Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { ImageViewer } from '@/components/image-viewer';
import { Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { hostPath } from '@/lib/attachments';
import { keepWorking } from '@/lib/background';
import { desktop } from '@/lib/desktop';
import { diag } from '@/lib/diag-log';
import { appIn, appOut, errorLines, FOTO_TOOLS, fotoLine, isPhoto, MARCA_BUSCA, PHONE_IN, PHONE_OUT, photoName, PICK_TOOLS, progressText, runScript, toolOf, toolUrl, type FotoTool, type MarcaBusca } from '@/lib/fotos-pro';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { unloadLlamaModel } from '@/providers/llama';
import { MEJORAR_DEFAULT, MEJORAR_PASOS, type MejorarPaso } from '@/lib/mejorar-fotos';
import { useLocalServers, waitForServer } from '@/store/local-servers';

/** Antes y después: arrastra la línea para comparar (la mitad izquierda es el original). */
function BeforeAfter({ before, after }: { before: string; after: string }) {
  const [w, setW] = useState(0);
  const [x, setX] = useState(0.5);
  const start = useRef(0.5);
  const width = useRef(0);
  width.current = w;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => (start.current = x),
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {uris.map((uri) => (
        <Pressable key={uri} disabled={!onOpen} onPress={() => onOpen?.(uri)} accessibilityRole={onOpen ? 'button' : 'image'} accessibilityLabel={label}>
          <Image source={{ uri }} resizeMethod="resize" resizeMode="cover" style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: '#000' }} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const idOf = (tool: FotoTool) => `${JOB_PREFIX}fotos-pro:${tool}`;

/** Carpeta de Debian (`/workspace/…`) vista desde la app; null si Debian no está instalado. */
function appDir(linuxPath: string): Directory | null {
  const ws = linuxState('debian').workspace;
  return ws ? new Directory(`file://${hostPath(linuxPath, ws)}`) : null;
}

/** Las fotos de una carpeta de la app, la más nueva primero. */
function photosIn(linuxPath: string): string[] {
  try {
    const dir = appDir(linuxPath);
    if (!dir?.exists) return [];
    return dir
      .list()
      .filter((f): f is File => f instanceof File && isPhoto(f.name))
      .sort((a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0))
      .map((f) => f.uri);
  } catch {
    return [];
  }
}

/** Vacía una carpeta de la app (solo tiene copias) y la deja lista. */
function emptyDir(linuxPath: string): Directory {
  const dir = appDir(linuxPath);
  if (!dir) throw new Error('Falta Debian (Explorar → Terminal Debian).');
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true, idempotent: true });
  return dir;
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
      if (f instanceof File && isPhoto(f.name) && !f.name.startsWith('iopaint-')) f.rename(`iopaint-${f.modificationTime ?? Date.now()}-${f.name}`);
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
const isPick = (key: FotoTool): key is PickTool => PICK_TOOLS.includes(key);

/** Quitar marcas de agua, ampliar, mejorar y cambiar la orientación de fotos con herramientas abiertas (en el Linux de la app o en tu PC). */
export default function FotosPro() {
  const [tool, setTool] = useState<FotoTool | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [equipo, setEquipo] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [pasos, setPasos] = useState<MejorarPaso[]>(MEJORAR_DEFAULT);
  const [detect, setDetect] = useState<MarcaBusca>('watermark');
  const [open, setOpen] = useState<PickTool | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [viewer, setViewer] = useState<string | null>(null);
  const busy = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  const done = useRef<(() => void) | null>(null);
  const shown = useLocalServers((s) => s.shown);

  const end = () => {
    stop.current?.();
    stop.current = null;
    done.current?.();
    done.current = null;
  };
  useEffect(() => end, []);
  // Lo guardado desde IOPaint se ve aquí al cerrar su página (y al entrar, lo de antes).
  useEffect(() => {
    if (!shown) setSaved(iopaintSaves());
  }, [shown]);

  const halt = () => {
    busy.current = false;
    if (tool) {
      agentStop(idOf(tool));
      useLocalServers.getState().unregister(idOf(tool));
    }
    end();
    setTool(null);
    setStatus('');
  };

  const start = async (key: FotoTool, run?: { entrada: string; salida: string; pasos?: string[]; detect?: MarcaBusca; after?: () => void }) => {
    // Con una herramienta en marcha, otro toque no la reinicia (relanzaba el script varias veces seguidas).
    if (busy.current) return;
    busy.current = true;
    const id = idOf(key);
    if (agentRunning(id)) agentStop(id);
    end();
    setEquipo('');
    setNotes([]);
    setTool(key);
    setError('');
    setStatus('Preparando… (la primera vez descarga modelos y puede tardar mucho)');
    // Los modelos de fotos piden varios GB: el del chat se descarga antes para no quedarse sin memoria.
    if (key !== 'orientacion') await unloadLlamaModel().catch(() => {});
    done.current = keepWorking(`Fotos pro: ${toolOf(key).title}`, '', { notify: !toolOf(key).serves });
    const tail: string[] = [];
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line === undefined) {
        listener.remove();
        busy.current = false;
        setStatus('');
        // El error de verdad (traceback de Python, fallo de git…) llega aparte, en `e.error` (stderr).
        const why = errorLines(e.error, tail);
        if (e.exit && e.exit !== 130) setError(`${why || 'Sin detalle.'}\n(código ${e.exit})`);
        else if (!toolOf(key).serves) {
          setStatus(`Listo. Revisa ${run?.salida ?? PHONE_OUT}`);
          run?.after?.();
        }
        useLocalServers.getState().unregister(id);
        done.current?.();
        done.current = null;
        diag('fotos_pro', 'fin', { tool: key, code: e.exit ?? 0, ...(e.exit && e.exit !== 130 ? { error: why.replace(/\s+/g, ' ').slice(-500) } : {}) });
        return;
      }
      tail.push(e.line);
      if (tail.length > 30) tail.shift();
      const ev = fotoLine(e.line);
      if (!ev) return;
      if (ev.kind === 'installing') setStatus(`Instalando ${ev.what} (solo la primera vez)…`);
      else if (ev.kind === 'device') setEquipo(ev.device === 'cuda' ? 'GPU NVIDIA' : 'procesador (sin GPU)');
      else if (ev.kind === 'warning') setNotes((n) => (n.includes(ev.text) ? n : [...n, ev.text]));
      else if (ev.kind === 'working') setStatus('Procesando las fotos…');
      else if (ev.kind === 'progress') setStatus(progressText(ev));
      else if (ev.kind === 'ready') {
        // La página se ve dentro de la app (vista local compartida); el botón flotante queda mientras siga encendida.
        setStatus('Abriendo la página…');
        useLocalServers.getState().register(id, toolOf(key).title, ev.url, true);
        void waitForServer(ev.url).then((ok) => {
          if (ok) setStatus('Encendida. Si cierras la vista, toca «Ver» para volver.');
          else setError('El servidor no respondió.');
        });
      }
    });
    stop.current = () => listener.remove();
    try {
      await agentStart(
        id,
        runScript(key, { base: '$HOME/fotos-pro', entrada: run?.entrada ?? PHONE_IN, salida: run?.salida ?? PHONE_OUT, ...(run?.pasos ? { pasos: run.pasos } : {}), ...(run?.detect ? { detect: run.detect } : {}) }),
        true,
      );
    } catch (e) {
      busy.current = false;
      setError(errorSummary(e));
      end();
    }
  };

  const toggle = (key: PickTool) => {
    if (open !== key) {
      setPicked([]);
      setResults([]);
    }
    setOpen(open === key ? null : key);
  };

  const pickPhotos = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: 20 });
    if (r.canceled || !r.assets.length) return;
    setPicked(r.assets.map((a) => a.uri));
    setResults([]);
  };

  /**
   * Copia las fotos elegidas a la carpeta de la app que ve Debian (`/workspace/fotos-pro/<herramienta>/entrada`, sin pedir
   * «Todo el almacenamiento») y las procesa; al terminar se ven aquí, con el antes y el después si es una sola.
   */
  const runPicked = async (key: PickTool) => {
    if (!picked.length || busy.current) return;
    try {
      const inDir = emptyDir(appIn(key));
      emptyDir(appOut(key));
      const stamp = Date.now();
      await Promise.all(picked.map((uri, i) => new File(uri).copy(new File(inDir, photoName(uri, stamp, i)))));
    } catch (e) {
      setTool(key);
      setError(`No pude preparar las fotos: ${errorSummary(e)}`);
      return;
    }
    setResults([]);
    await start(key, {
      entrada: appIn(key),
      salida: appOut(key),
      ...(key === 'mejorar' ? { pasos } : {}),
      ...(key === 'marcas' ? { detect } : {}),
      after: () => {
        const out = photosIn(appOut(key));
        setResults(out);
        setStatus(out.length ? `Listo: ${out.length} foto${out.length === 1 ? '' : 's'}. Tócala para verla, guardarla en la galería o compartirla.` : 'Terminó sin fotos nuevas (mira los avisos).');
      },
    });
  };

  return (
    <Screen>
      <BackHeader title="Fotos pro" subtitle="Quitar marcas, ampliar, mejorar y cambiar la orientación" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
        <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
          <T size={13} weight="semibold">Herramientas abiertas, en tu teléfono o en tu PC Linux</T>
          <T size={12} tone="muted">
            En el teléfono corren en el Linux de la app, solo con procesador: la primera instalación baja varios GB y cada foto tarda. Con GPU NVIDIA en el PC va mucho más rápido.
            Rellenar o ampliar una foto inventa píxeles nuevos: lo que no se toca queda igual, pero lo rellenado no es «original».
          </T>
        </Glass>
        {desktop ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">En este equipo</T>
            <T size={12} tone="muted">Abre una terminal en la carpeta de PyroHorns y ejecuta (instala la primera vez; usa tu GPU NVIDIA si hay):</T>
            {FOTO_TOOLS.map((t) => (
              <T key={t.key} size={12} selectable style={{ fontFamily: 'monospace' }}>{`bash kubuntu/fotos-pro.sh ${t.key}`}</T>
            ))}
            <T size={11} tone="muted">Fotos en ~/FotosPro/entrada y resultados en ~/FotosPro/salida.</T>
          </Glass>
        ) : (
          <>
            <SectionLabel>Elige una herramienta</SectionLabel>
            <Group>
              {FOTO_TOOLS.map((t, i) => (
                <Item
                  key={t.key}
                  first={i === 0}
                  icon="chip"
                  title={t.title}
                  subtitle={`${t.what}\n${t.privacy}`}
                  onPress={() => (isPick(t.key) ? toggle(t.key) : void start(t.key, t.key === 'todo' ? { entrada: appIn('todo'), salida: appOut('todo') } : undefined))}
                />
              ))}
            </Group>
            {open ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
                <T size={13} weight="semibold">{toolOf(open).title}</T>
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
                  <Pill small primary={!picked.length} label={picked.length ? 'Cambiar fotos' : 'Elegir fotos de la galería'} onPress={() => void pickPhotos()} />
                  {picked.length ? <Pill small primary label={`${PICK_COPY[open].run} (${picked.length})`} onPress={() => void runPicked(open)} /> : null}
                  <Pill small label="Toda la carpeta del teléfono" onPress={() => void start(open, { entrada: PHONE_IN, salida: PHONE_OUT, ...(open === 'mejorar' ? { pasos } : {}), ...(open === 'marcas' ? { detect } : {}) })} />
                </View>
                {picked.length === 1 && results.length === 1 ? (
                  <BeforeAfter before={picked[0]!} after={results[0]!} />
                ) : picked.length === 1 ? (
                  <Image source={{ uri: picked[0] }} resizeMethod="resize" resizeMode="contain" style={{ width: '100%', height: 220, borderRadius: 14 }} />
                ) : picked.length ? (
                  <Thumbs uris={picked} label="Foto elegida" />
                ) : null}
                {results.length ? (
                  <>
                    <T size={12} weight="semibold">Resultado (toca para guardar o compartir)</T>
                    <Thumbs uris={results} label="Foto procesada. Toca para verla, guardarla o compartirla" onOpen={setViewer} />
                  </>
                ) : null}
              </Glass>
            ) : null}
            {saved.length ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                <T size={13} weight="semibold">Guardadas desde IOPaint</T>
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
            {status ? <T size={12} tone="muted">{status}</T> : null}
            {equipo ? <T size={11} tone="muted">{`Usando: ${equipo}`}</T> : null}
            {tool === 'todo' ? <T size={11} tone="muted">En la página sube tu foto, pinta lo que quieres borrar y toca el disquete («Save»): aparece aquí, en «Guardadas desde IOPaint».</T> : null}
            {tool === 'orientacion' ? <T size={11} tone="muted">En la página pega tu llave, sube la foto y toca «Download»: queda en la galería, álbum «PyroHorns».</T> : null}
            {notes.map((n) => <T key={n} size={11} tone="muted">{`Aviso: ${n}`}</T>)}
            {error ? <T size={12} style={{ color: COLOR_ERROR }}>{error}</T> : null}
            {toolOf(tool).serves ? <Pill small label="Ver" onPress={() => useLocalServers.getState().show(idOf(tool))} /> : null}
            <Pill small label="Detener" onPress={halt} />
          </Glass>
        ) : null}
        {tool && toolOf(tool).serves ? <T size={10} tone="muted">{`Servidor local ${toolUrl(tool)}`}</T> : null}
      </ScrollView>
      {viewer ? <ImageViewer url={viewer} alt="Foto de Fotos pro" onClose={() => setViewer(null)} /> : null}
    </Screen>
  );
}
