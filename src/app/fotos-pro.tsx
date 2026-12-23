import { addAgentListener, agentRunning, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { COLOR_ERROR } from '@/theme/tokens';
import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File } from 'expo-file-system';
import { Image, PanResponder, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Chip, Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { keepWorking } from '@/lib/background';
import { desktop } from '@/lib/desktop';
import { diag } from '@/lib/diag-log';
import { errorLines, FOTO_TOOLS, fotoLine, PHONE_IN, PHONE_OUT, runScript, toolOf, toolUrl, type FotoTool } from '@/lib/fotos-pro';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { unloadLlamaModel } from '@/providers/llama';
import { MEJORAR_DEFAULT, MEJORAR_PASOS, type MejorarPaso } from '@/lib/mejorar-fotos';
import { useLocalServers, waitForServer } from '@/store/local-servers';

/** Carpetas propias de «Mejorar fotos» con una foto de la galería (aparte de las de «carpeta entera»). */
const MEJORAR_IN = `${PHONE_IN.replace(/entrada$/, '')}mejorar/entrada`;
const MEJORAR_OUT = `${PHONE_IN.replace(/entrada$/, '')}mejorar/salida`;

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
      <Image source={{ uri: after }} resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} />
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: w * x, overflow: 'hidden' }}>
        <Image source={{ uri: before }} resizeMode="contain" style={{ width: w, height: '100%' }} />
      </View>
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: w * x - 1, width: 2, backgroundColor: '#fff' }} />
    </View>
  );
}

const idOf = (tool: FotoTool) => `${JOB_PREFIX}fotos-pro:${tool}`;

// La espera de servidor viene de `local-servers.ts` (una sola fuente).
// Se importa como `waitForServer` arriba.

/** Quitar marcas de agua y cambiar la orientación de fotos con herramientas abiertas (en el Linux de la app o en tu PC). */
export default function FotosPro() {
  const [tool, setTool] = useState<FotoTool | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [equipo, setEquipo] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [pasos, setPasos] = useState<MejorarPaso[]>(MEJORAR_DEFAULT);
  const [panel, setPanel] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const busy = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  const done = useRef<(() => void) | null>(null);

  const end = () => {
    stop.current?.();
    stop.current = null;
    done.current?.();
    done.current = null;
  };
  useEffect(() => end, []);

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

  const start = async (key: FotoTool, run?: { entrada: string; salida: string; pasos?: string[]; after?: () => void }) => {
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
      else if (ev.kind === 'warning') setNotes((n) => (n.includes(ev.text) ? n : [...n, ev.text]))
      else if (ev.kind === 'working') setStatus('Procesando las fotos de la carpeta de entrada…');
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
      await agentStart(id, runScript(key, { base: '$HOME/fotos-pro', entrada: run?.entrada ?? PHONE_IN, salida: run?.salida ?? PHONE_OUT, ...(run?.pasos ? { pasos: run.pasos } : {}) }), true);
    } catch (e) {
      busy.current = false;
      setError(errorSummary(e));
      end();
    }
  };

  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    setPicked(r.assets[0].uri);
    setResult(null);
  };

  /** Copia la foto elegida a la carpeta que ve el Linux de la app y la mejora; al terminar enseña el antes y el después. */
  const improvePicked = async () => {
    if (!picked || busy.current) return;
    try {
      const inDir = new Directory(`file://${MEJORAR_IN}`);
      inDir.create({ idempotent: true, intermediates: true });
      const existing = inDir.list();
      if (existing.length > 0) {
        const confirmed = await new Promise<boolean>((resolve) =>
          Alert.alert('Carpeta de mejoras', `Hay ${existing.length} archivo(s) de antes. Se borran para preparar la foto nueva.`, [
            { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Continuar', onPress: () => resolve(true) },
          ]),
        );
        if (!confirmed) return;
      }
      for (const old of inDir.list()) old.delete();
      const ext = (picked.match(/\.(png|jpe?g|webp)(?:\?|$)/i)?.[1] ?? 'jpg').toLowerCase();
      const name = `foto-${Date.now()}`;
      const copy = new File(inDir, `${name}.${ext}`);
      new File(picked).copy(copy);
      await start('mejorar', { entrada: MEJORAR_IN, salida: MEJORAR_OUT, pasos, after: () => setResult(`file://${MEJORAR_OUT}/${name}_mejorada.png`) });
    } catch (e) {
      setError(`No pude preparar la foto (¿falta «Todo el almacenamiento»?): ${errorSummary(e)}`);
    }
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
                <Item key={t.key} first={i === 0} icon="chip" title={t.title} subtitle={`${t.what}\n${t.privacy}`} onPress={() => (t.key === 'mejorar' ? setPanel((v) => !v) : void start(t.key))} />
              ))}
            </Group>
            {panel ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 8 }}>
                <T size={13} weight="semibold">Mejorar fotos</T>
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
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pill small label={picked ? 'Cambiar foto' : 'Elegir foto de la galería'} onPress={() => void pickPhoto()} />
                  {picked ? <Pill small label="Mejorar esta foto" onPress={() => void improvePicked()} /> : null}
                  <Pill small label="Mejorar toda la carpeta de entrada" onPress={() => void start('mejorar', { entrada: PHONE_IN, salida: PHONE_OUT, pasos })} />
                </View>
                {picked && result ? <BeforeAfter before={picked} after={result} /> : picked ? <Image source={{ uri: picked }} resizeMode="contain" style={{ width: '100%', height: 220, borderRadius: 14 }} /> : null}
                {result ? <T size={11} tone="muted">{`Guardada en ${MEJORAR_OUT}`}</T> : null}
              </Glass>
            ) : null}
            <T size={11} tone="muted">{`Para «Quitar marcas», «Ampliar» y la carpeta entera de «Mejorar», pon las fotos en ${PHONE_IN} (hace falta «Todo el almacenamiento»). Resultados en ${PHONE_OUT}.`}</T>
          </>
        )}
        {tool ? (
          <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
            <T size={13} weight="semibold">{toolOf(tool).title}</T>
            {status ? <T size={12} tone="muted">{status}</T> : null}
            {equipo ? <T size={11} tone="muted">{`Usando: ${equipo}`}</T> : null}
            {notes.map((n) => <T key={n} size={11} tone="muted">{`Aviso: ${n}`}</T>)}
            {error ? <T size={12} style={{ color: COLOR_ERROR }}>{error}</T> : null}
            {tool && toolOf(tool).serves ? <Pill small label="Ver" onPress={() => useLocalServers.getState().show(idOf(tool))} /> : null}
            <Pill small label="Detener" onPress={halt} />
          </Glass>
        ) : null}
        {tool && toolOf(tool).serves ? <T size={10} tone="muted">{`Servidor local ${toolUrl(tool)}`}</T> : null}
      </ScrollView>
    </Screen>
  );
}
