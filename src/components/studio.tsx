import { useSeconds } from '@/lib/use-seconds';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, View } from 'react-native';
import { DeckReview } from '@/components/deck-review';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Group, Item, SectionLabel } from '@/components/list';
import { Markdown } from '@/components/markdown';
import { MindMap } from '@/components/mindmap';
import { Diagram } from '@/components/cuaderno/diagram';
import { Timeline } from '@/components/cuaderno/timeline';
import { MindMapGraph } from '@/components/cuaderno/mindmap-graph';
import { Chip, Pill } from '@/components/premium';
import { TileGrid } from '@/components/tiles';
import { T } from '@/components/text';
import { useUndo } from '@/components/use-undo';
import { QuizPlay } from '@/components/cuaderno/quiz';
import { Presenter } from '@/components/cuaderno/slides';
import { customPrompt, DUO_LENGTHS, duoPrompt, HOSTS, parseDuo, parseQuiz, parseSlides, parseTable, tableCsv, type DuoLength } from '@/lib/cuaderno';
import { longAnswer } from '@/lib/engine';
import { CONTEXTO_AGENTE, CONTEXTO_TELEFONO } from '@/lib/estudio-modelo';
import { conEstudio, opcionesTurno } from '@/lib/estudio-run';
import { ARTIFACTS, artifactPrompt, cleanArtifact, parseCards, pickContext, type ArtifactKind } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { parseOutline } from '@/lib/mindmap';
import { writeInFolder } from '@/lib/respaldo-auto';
import { captureAsDataUri, editorialHtml, exportArtifactPdf, flashcardsHtml, visualHtml } from '@/lib/cuaderno-pdf';
import { chapterScriptPrompt, parseChapters } from '@/lib/cuaderno-audio';
import { exportarPodcast, exportarVideoNarrado, MIN_POR_IMAGEN, type Avance } from '@/lib/podcast-export';
import { HABILIDADES_ANIMACION, seecodeDeCuaderno, type HabilidadAnimacion } from '@/lib/animacion';
import { crearAnimacion } from '@/lib/animacion-run';
import { parseDiagram } from '@/lib/cuaderno-diagram';
import { openMedia, saveMediaToGallery, shareMedia } from '@pyrohorns/llama';
import { Directory } from 'expo-file-system';
import { speakDuo, stopDuo } from '@/lib/voice/duo';
import { speakText } from '@/lib/voice/speak';
import { chunksOfDoc, uid, useChat } from '@/store/chat';
import { bookOf, useCuadernos, type StudioItem } from '@/store/cuadernos';
import { useMazos } from '@/store/mazos';
import { useTheme } from '@/theme/use-palette';
import { DiagramaAnimado, PaginaAnimada } from './pagina-animada';
import { Spinner } from './spinner';

/** Preguntas con la respuesta tapada: primero la piensas y después la miras. */
function Quiz({ cards }: { cards: { q: string; a: string }[] }) {
  const [shown, setShown] = useState<number[]>([]);
  return (
    <View style={{ gap: 12 }}>
      {cards.map((card, i) => (
        <View key={i} style={{ gap: 4 }}>
          <T weight="semibold" selectable>{`${i + 1}. ${card.q}`}</T>
          {shown.includes(i) ? (
            <T selectable>{card.a}</T>
          ) : (
            <Pressable onPress={() => setShown((list) => [...list, i])} accessibilityRole="button" hitSlop={8}>
              <T size={13} tone="ink" weight="semibold">Ver respuesta</T>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

/** P068: la explicación animada no es un artefacto de texto (no va en `ARTIFACTS`, que también usa la sincronización con Drive). */
const ANIMADA = { id: 'animada', label: 'Explicación animada', emoji: '🎞', what: 'Una página animada o en 3D, hecha por OpenCode o Claude Code' } as const;
const kindOf = (id: string) => (id === ANIMADA.id ? ANIMADA : ARTIFACTS.find((a) => a.id === id));
/** Para qué sirve cada habilidad, en el panel de la explicación animada. */
const PARA_QUE: Record<HabilidadAnimacion, string> = { anima: 'biología', anatomy: 'cómo funciona algo', teardown: 'objeto 3D', factory: 'proceso o fábrica', seecode: 'diagrama' };
const dayLabel = (at: number) => new Date(at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });

/**
 * El «estudio» de un cuaderno (como el Studio de NotebookLM y better-vault): el modelo local saca material de las fuentes y cada
 * resultado queda guardado en una lista para volver a abrirlo.
 */
export function Studio({ library, onVerFuentes }: { library: string; onVerFuentes?: () => void }) {
  const docs = useChat((s) => s.docs);
  const decks = useMazos((s) => s.decks);
  const books = useCuadernos((s) => s.books);
  const saved = bookOf(books, library).studio;
  const undo = useUndo();
  const theme = useTheme();
  const [busy, setBusy] = useState<ArtifactKind | null>(null);
  const [live, setLive] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [network, setNetwork] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  /** P061 (B y C): el podcast, el video o la ilustración en curso, con su avance; se puede detener. */
  const [trabajo, setTrabajo] = useState<(Avance & { id: string; que: string }) | null>(null);
  const corte = useRef<AbortController | null>(null);
  const visualRef = useRef<ComponentRef<typeof View>>(null);
  // «Audio con presentadores» y «Pídele lo que quieras» piden datos antes de crear.
  const [panel, setPanel] = useState<'duo' | 'libre' | 'animada' | null>(null);
  /** P068: la explicación animada en curso (con qué agente y su última línea). */
  const [animando, setAnimando] = useState<{ quien: string; linea: string } | null>(null);
  const [habilidad, setHabilidad] = useState<HabilidadAnimacion | null>(null);
  const [verAnimar, setVerAnimar] = useState('');
  const [duoLength, setDuoLength] = useState<DuoLength>('normal');
  const [hostCount, setHostCount] = useState(2);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState('');
  const [request, setRequest] = useState('');
  const [playing, setPlaying] = useState<number | null>(null);
  /** P061: con qué modelo se está escribiendo. */
  const [quien, setQuien] = useState('');
  const stop = useRef<AbortController | null>(null);
  const name = library || 'Sueltos';
  // P116: sin fuentes encendidas no hay nada que crear; se dice qué hacer en vez de un botón que solo falla.
  const hayFuentes = docs.some((x) => (x.library ?? '') === library && x.scope === 'notebook' && x.active);
  const deckId = `estudio:${library}`;
  const hosts = HOSTS.slice(0, hostCount);
  const item = useMemo(() => saved.find((s) => s.id === openId) ?? null, [saved, openId]);

  const seconds = useSeconds(!!busy || !!animando);
  // Al salir de la pantalla se deja de escribir y de hablar.
  useEffect(() => () => (stop.current?.abort(), stopDuo()), []);

  const play = (text: string) => void speakDuo(parseDuo(text, hosts), setPlaying, () => setPlaying(null), hosts.length);
  const start = (kind: ArtifactKind) => (kind.id === 'duo' || kind.id === 'libre' ? setPanel(panel === kind.id ? null : kind.id) : void make(kind));

  const make = async (kind: ArtifactKind) => {
    if (busy) return;
    if (kind.id === 'libre' && request.trim().length < 5) return void Alert.alert('Falta la petición', 'Escribe qué quieres que haga con tus fuentes.');
    setPanel(null);
    stopDuo();
    setPlaying(null);
    setBusy(kind);
    setOpenId(null);
    setLive('');
    const control = new AbortController();
    stop.current = control;
    try {
      const texts: string[] = [];
      const used: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === library && x.scope === 'notebook' && x.active)) {
        texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
        used.push(d.name);
      }
      if (!texts.length) throw new Error('Este cuaderno no tiene fuentes encendidas. Agrega un archivo, texto o enlace en la pestaña Fuentes y enciende su interruptor.');
      // P061 (D): el modelo elegido para este cuaderno (en «Automático», OpenCode → Claude Code → el del chat); un agente lee mucho más.
      const { valor: raw, turno } = await conEstudio(
        library,
        (t) => {
          setLive('');
          const context = pickContext(texts, t.contexto);
          const ask = kind.id === 'duo' ? duoPrompt(context, name, duoLength, focus, hosts, profiles) : kind.id === 'libre' ? customPrompt(context, name, request) : artifactPrompt(kind, context, name);
          const grande = t.contexto > CONTEXTO_TELEFONO;
          return longAnswer(ask, { maxChars: kind.maxTokens * (grande ? 15 : 5), signal: control.signal, onText: (x) => setLive(cleanArtifact(x)), ...opcionesTurno(t) });
        },
        { signal: control.signal, onTurno: (t) => setQuien(t.etiqueta) },
      );
      const text = cleanArtifact(raw);
      if (!text) {
        if (!control.signal.aborted) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
        return;
      }
      const made: StudioItem = { id: uid(), kind: kind.id, title: kind.id === 'libre' ? request.trim().slice(0, 60) : kind.label, text, sources: used, at: Date.now(), modelo: turno.etiqueta };
      useCuadernos.getState().patch(library, (b) => ({ studio: [made, ...b.studio].slice(0, 40) }));
      setOpenId(made.id);
      if (kind.id === 'audio' && !control.signal.aborted) speakText(text);
      if (kind.id === 'duo' && !control.signal.aborted) play(text);
    } catch (e) {
      if (!control.signal.aborted) Alert.alert('No se pudo crear', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
      setQuien('');
    }
  };

  const saveNote = (it: StudioItem) => {
    useChat.getState().saveItem({ id: uid(), kind: 'note', title: `${name}: ${it.title}`, text: `${it.text}\n\n#estudio`, createdAt: Date.now(), updatedAt: Date.now() });
    Alert.alert('Guardada', 'Está en la pestaña Notas del cuaderno y en tus notas.');
  };
  const exportFile = async (it: StudioItem, ext: 'md' | 'csv') => {
    try {
      const table = ext === 'csv' ? parseTable(it.text) : null;
      const body = ext === 'csv' ? tableCsv(table!) : `# ${it.title}\n\n${it.text}\n\nFuentes: ${it.sources.join(', ')}\n`;
      const folder = await Directory.pickDirectoryAsync();
      const file = `${name} - ${it.title}.${ext}`.replace(/[\\/:*?"<>|]+/g, ' ');
      await writeInFolder(folder.uri, file, body, ext === 'csv' ? 'text/csv' : 'text/markdown');
      Alert.alert('Exportado', `«${file}» en «${folder.name}».`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) Alert.alert('No se pudo exportar', e instanceof Error ? e.message : errorSummary(e));
    }
  };
  const remove = (it: StudioItem) => {
    const book = bookOf(useCuadernos.getState().books, library);
    useCuadernos.getState().patch(library, (b) => ({ studio: b.studio.filter((s) => s.id !== it.id) }));
    setOpenId(null);
    stopDuo();
    setPlaying(null);
    undo('Material borrado', () => useCuadernos.getState().patch(library, () => ({ studio: book.studio })));
  };

  if (review && decks[deckId]) return <DeckReview deck={decks[deckId]!} onClose={() => setReview(false)} />;

  /** Fuentes visuales (diagrama, línea de tiempo, esquema) se capturan como imagen; el resto va directo como texto editorial. */
  const exportPdf = async (it: StudioItem, cards: { q: string; a: string }[], visual: boolean) => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      let html: string;
      if (cards.length) {
        html = flashcardsHtml(cards, `${it.title} · ${name}`);
      } else if (visual) {
        // P068: el diagrama animado cambia al dibujo propio al exportar; se espera a que se vea antes de capturarlo.
        if (it.kind === 'diagrama') await new Promise((r) => setTimeout(r, 400));
        const dataUri = await captureAsDataUri(visualRef as unknown as Parameters<typeof captureAsDataUri>[0]);
        html = visualHtml(`${it.title} · ${name}`, dataUri, { color: theme.ember }, true);
      } else {
        html = editorialHtml(it.title, it.text, it.sources, { color: theme.ember });
      }
      const file = await exportArtifactPdf(html, `${name} - ${it.title}`);
      Alert.alert('PDF exportado', `«${file}» en la carpeta que elegiste.`);
    } catch (e) {
      if (!/cancel/i.test(String(e))) Alert.alert('No se pudo exportar el PDF', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setExportingPdf(false);
    }
  };

  /** Lanza un trabajo largo (podcast, video, ilustración) con su avance; al terminar guarda lo hecho en el material. */
  const correr = async (it: StudioItem, que: string, fn: (avance: (a: Avance) => void, signal: AbortSignal) => Promise<Partial<StudioItem> & { aviso: string }>) => {
    if (trabajo) return;
    const control = new AbortController();
    corte.current = control;
    setTrabajo({ id: it.id, que, texto: 'Preparando…', parte: 0 });
    try {
      const { aviso, ...cambio } = await fn((a) => setTrabajo({ id: it.id, que, ...a }), control.signal);
      useCuadernos.getState().patch(library, (b) => ({ studio: b.studio.map((x) => (x.id === it.id ? { ...x, ...cambio } : x)) }));
      Alert.notice(aviso);
    } catch (e) {
      if (!control.signal.aborted) Alert.alert(`No se pudo: ${que}`, e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setTrabajo(null);
    }
  };
  const aGaleria = async (ruta: string, mime: string) => saveMediaToGallery(ruta, mime, 'Cuadernos').catch(() => `file://${ruta}`);

  /** B: el diálogo, con las voces propias del teléfono, como .m4a con capítulos (y en Música → PyroHorns → Cuadernos). */
  const guardarPodcast = (it: StudioItem) =>
    void correr(it, 'Guardar el podcast', async (avance, signal) => {
      const ruta = await exportarPodcast({ turnos: parseDuo(it.text, hosts), hosts, nombre: `${name} - ${it.title}`, avance, signal });
      return { audio: await aGaleria(ruta, 'audio/mp4'), aviso: 'Podcast guardado en Música → PyroHorns → Cuadernos' };
    });

  /** El audio de un narrador, por capítulos (los escribe el modelo de estudio), con la voz propia del teléfono. */
  const guardarCapitulos = (it: StudioItem) =>
    void correr(it, 'Audio con capítulos', async (avance, signal) => {
      const texts: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === library && x.scope === 'notebook' && x.active)) texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
      if (!texts.length) throw new Error('Este cuaderno no tiene fuentes encendidas. Agrega un archivo, texto o enlace en la pestaña Fuentes y enciende su interruptor.');
      avance({ texto: 'Escribiendo los capítulos…', parte: 0.02 });
      const { valor: raw } = await conEstudio(library, (t) => longAnswer(chapterScriptPrompt(pickContext(texts, t.contexto), name, 5), { maxChars: t.contexto > CONTEXTO_TELEFONO ? 9000 : 3000, signal, ...opcionesTurno(t) }), { signal });
      const chapters = parseChapters(cleanArtifact(raw));
      if (chapters.length < 2) throw new Error('El modelo no devolvió capítulos claros. Prueba otra vez.');
      const ruta = await exportarPodcast({ turnos: chapters.map((c) => ({ host: 0, text: c.body })), hosts: ['Luis'], titulos: chapters.map((c) => c.title), nombre: `${name} - ${it.title}`, avance, signal });
      return { audio: await aGaleria(ruta, 'audio/mp4'), aviso: `Audio con ${chapters.length} capítulos en Música → PyroHorns → Cuadernos` };
    });

  /** C: el video de la presentación con una ilustración por diapositiva (todas) y su narración. */
  const videoConImagenes = (it: StudioItem, slides: ReturnType<typeof parseSlides>) =>
    Alert.alert(
      '🎬 Video con imágenes y voz',
      `Dibuja ${slides.length} ilustraciones en el teléfono (≈ ${slides.length * MIN_POR_IMAGEN} min en total) y lee cada diapositiva con la voz. Sigue aunque salgas de la app.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Solo voz (rápido)', onPress: () => void hacerVideo(it, slides, false) },
        { text: 'Con imágenes', onPress: () => void hacerVideo(it, slides, true) },
      ],
    );
  const hacerVideo = (it: StudioItem, slides: ReturnType<typeof parseSlides>, conImagenes: boolean) =>
    void correr(it, 'Video de la presentación', async (avance, signal) => {
      const { galeria, imagenes } = await exportarVideoNarrado({ slides, nombre: `${name} - ${it.title}`, cuaderno: library, colores: theme.orb.map((c) => String(c).replace(/^#/, '')), conImagenes, avance, signal });
      return { video: galeria, aviso: `Video guardado en Películas → PyroHorns → Cuadernos${conImagenes ? ` (${imagenes} de ${slides.length} con imagen)` : ''}` };
    });

  /** P068: la explicación animada (decidido: el mismo «Estudia con…» del cuaderno, OpenCode y luego Claude Code). */
  const animar = async () => {
    if (busy || animando) return;
    setPanel(null);
    const control = new AbortController();
    stop.current = control;
    setAnimando({ quien: '', linea: 'Leyendo tu material…' });
    try {
      const texts: string[] = [];
      const used: string[] = [];
      for (const d of docs.filter((x) => (x.library ?? '') === library && x.scope === 'notebook' && x.active)) {
        texts.push(...(await chunksOfDoc(d.id)).map((c) => c.text));
        used.push(d.name);
      }
      if (!texts.length) throw new Error('Este cuaderno no tiene fuentes encendidas. Agrega un archivo, texto o enlace en la pestaña Fuentes y enciende su interruptor.');
      const que = verAnimar.trim();
      const { html, agente } = await crearAnimacion(
        library,
        { tema: name, pedido: que || 'lo más importante del material, paso a paso, para entenderlo de un vistazo.', fuentes: pickContext(texts, CONTEXTO_AGENTE), ...(habilidad ? { habilidad } : {}) },
        { signal: control.signal, onTurno: (quien) => setAnimando({ quien, linea: 'Preparando…' }), onLinea: (linea) => setAnimando((a) => (a ? { ...a, linea: linea.slice(0, 120) } : a)) },
      );
      const made: StudioItem = { id: uid(), kind: ANIMADA.id, title: que ? que.slice(0, 60) : ANIMADA.label, text: que || 'Lo más importante del material, animado.', sources: used, at: Date.now(), modelo: agente, pagina: html };
      useCuadernos.getState().patch(library, (b) => ({ studio: [made, ...b.studio].slice(0, 40) }));
      setOpenId(made.id);
    } catch (e) {
      if (!control.signal.aborted) Alert.alert('No se pudo crear la animación', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setAnimando(null);
    }
  };

  const show = (it: StudioItem) => {
    const cards = ['preguntas', 'tarjetas'].includes(it.kind) ? parseCards(it.text) : [];
    const quiz = it.kind === 'cuestionario' ? parseQuiz(it.text) : [];
    const slides = it.kind === 'presentacion' ? parseSlides(it.text) : [];
    const table = it.kind === 'tabla' ? parseTable(it.text) : null;
    const turns = it.kind === 'duo' ? parseDuo(it.text, HOSTS) : [];
    // Diagrama, línea de tiempo y esquema son los que se pueden capturar como imagen para el PDF.
    const visual = it.kind === 'diagrama' || it.kind === 'tiempo' || (it.kind === 'esquema' && parseOutline(it.text, name).children.length > 0);
    return (
      <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
        <T weight="semibold">{`${it.auto ? '🤖 ' : ''}${kindOf(it.kind)?.emoji ?? '📄'} ${it.title} · ${name}`}</T>
        {quiz.length >= 2 ? (
          <QuizPlay key={it.id} questions={quiz} />
        ) : cards.length ? (
          <Quiz key={it.id} cards={cards} />
        ) : it.kind === 'diagrama' ? (
          <View ref={visualRef} collapsable={false} style={{ gap: 8 }}>
            {it.imagen ? <Image source={{ uri: it.imagen }} style={{ width: '100%', aspectRatio: 1, borderRadius: 16 }} resizeMode="cover" accessibilityLabel={`Ilustración de ${it.title}`} /> : null}
            {/* P068: animado con seecode en lugar de la imagen fija; para el PDF se captura el dibujo propio. */}
            {exportingPdf ? <Diagram text={it.text} subject={name} /> : <DiagramaAnimado spec={seecodeDeCuaderno(parseDiagram(it.text), it.title)} simple={<Diagram text={it.text} subject={name} />} />}
          </View>
        ) : it.kind === ANIMADA.id && it.pagina ? (
          <PaginaAnimada ruta={it.pagina} alto={440} />
        ) : it.kind === 'tiempo' ? (
          <View ref={visualRef} collapsable={false}>
            <Timeline text={it.text} subject={name} />
          </View>
        ) : it.kind === 'esquema' && parseOutline(it.text, name).children.length ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <Chip label={network ? '🌳 Ver como árbol' : '🕸️ Ver como red'} soft onPress={() => setNetwork((v) => !v)} />
            </View>
            <View ref={visualRef} collapsable={false}>
              {network ? <MindMapGraph text={it.text} subject={name} /> : <MindMap text={it.text} subject={name} />}
            </View>
          </View>
        ) : turns.length ? (
          <View style={{ gap: 8 }}>
            {turns.map((t, i) => (
              <T key={i} size={14} weight={playing === i ? 'bold' : 'regular'} tone={playing === i ? 'ink' : 'text'} selectable>{`${HOSTS[t.host] ?? HOSTS[0]}: ${t.text}`}</T>
            ))}
          </View>
        ) : slides.length >= 2 ? (
          <View style={{ gap: 8 }}>
            {slides.map((s, i) => (
              <View key={i}>
                <T weight="semibold">{`${i + 1}. ${s.title}`}</T>
                {s.points.map((p, j) => (
                  <T key={j} size={13}>{`• ${p}`}</T>
                ))}
              </View>
            ))}
          </View>
        ) : (
          <Markdown text={it.text} />
        )}
        {it.sources.length ? <T size={11} tone="muted">{`Fuentes: ${it.sources.join(', ')}${it.modelo ? ` · Lo escribió ${it.modelo}` : ''}`}</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {slides.length >= 2 ? <Chip label="▶ Presentar" onPress={() => setPresenting(true)} /> : null}
          <Chip label="Guardar como nota" onPress={() => saveNote(it)} />
          {cards.length ? <Chip label="Memorizar (repaso)" onPress={() => Alert.alert('Mazo actualizado', `${useMazos.getState().add(deckId, name, cards)} tarjetas nuevas en «${name}».`)} /> : null}
          {quiz.length >= 2 ? <Chip label="Memorizar (repaso)" soft onPress={() => Alert.alert('Mazo actualizado', `${useMazos.getState().add(deckId, name, quiz.map((q) => ({ q: q.q, a: `${q.options[q.answer]}${q.why ? `. ${q.why}` : ''}` })))} tarjetas nuevas en «${name}».`)} /> : null}
          {it.kind === 'duo' ? <Chip label={playing === null ? '▶ Escuchar el diálogo' : '■ Detener'} onPress={() => (playing === null ? play(it.text) : (stopDuo(), setPlaying(null)))} /> : <Chip label="🔊 Escuchar" soft onPress={() => speakText(it.text)} />}
          {table ? <Chip label="Exportar CSV" soft onPress={() => void exportFile(it, 'csv')} /> : null}
          <Chip label="Exportar Markdown" soft onPress={() => void exportFile(it, 'md')} />
          {it.kind !== 'duo' && it.kind !== 'audio' ? (
            <Chip label={exportingPdf ? 'Exportando PDF…' : '📄 Exportar PDF'} soft onPress={() => void exportPdf(it, cards.length ? cards : quiz.length ? quiz.map((q) => ({ q: q.q, a: q.options[q.answer] ?? '' })) : [], visual)} />
          ) : null}
          {it.kind === 'audio' ? <Chip label="🎧 Audio con capítulos (voz natural)" soft onPress={() => guardarCapitulos(it)} /> : null}
          {it.kind === 'duo' ? <Chip label="💾 Guardar podcast (.m4a)" soft onPress={() => guardarPodcast(it)} /> : null}
          {slides.length >= 2 ? <Chip label="🎬 Video con imágenes y voz" soft onPress={() => videoConImagenes(it, slides)} /> : null}
          {it.audio ? <Chip label="▶ Abrir el audio" onPress={() => openMedia(it.audio!, 'audio/mp4')} /> : null}
          {it.audio ? <Chip label="Compartir audio" soft onPress={() => shareMedia(it.audio!, 'audio/mp4')} /> : null}
          {it.video ? <Chip label="▶ Abrir el video" onPress={() => openMedia(it.video!, 'video/mp4')} /> : null}
          {it.video ? <Chip label="Compartir video" soft onPress={() => shareMedia(it.video!, 'video/mp4')} /> : null}
          <Chip label="Borrar" soft onPress={() => remove(it)} />
          <Chip label="‹ Volver" soft onPress={() => (stopDuo(), setPlaying(null), setOpenId(null))} />
        </View>
        {trabajo?.id === it.id ? (
          <Glass style={{ borderRadius: 14, padding: 10, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Spinner />
              <T size={12} weight="semibold" style={{ flex: 1 }}>{trabajo.que}</T>
              <Pill small label="Detener" onPress={() => corte.current?.abort()} />
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(127,127,127,0.25)', overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(Math.min(1, Math.max(0.02, trabajo.parte)) * 100)}%`, height: 6, backgroundColor: theme.ember }} />
            </View>
            <T size={11} tone="muted">{trabajo.texto}</T>
          </Glass>
        ) : null}
        {presenting && slides.length >= 2 ? <Presenter slides={slides} title={it.title} onClose={() => setPresenting(false)} /> : null}
      </Glass>
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {animando ? (
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Spinner />
            <T size={13} style={{ flex: 1 }}>{`Haciendo la explicación animada${animando.quien ? ` con ${animando.quien}` : ''} · ${seconds} s`}</T>
            <Pill small label="Detener" onPress={() => stop.current?.abort()} />
          </View>
          <T size={11} tone="muted" numberOfLines={2}>{animando.linea}</T>
        </Glass>
      ) : busy ? (
        <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Spinner />
            <T size={13} style={{ flex: 1 }}>{`${live ? 'Escribiendo' : 'Leyendo tu material'} «${busy.label}»${quien ? ` con ${quien}` : ''} · ${seconds} s`}</T>
            <Pill small label="Detener" onPress={() => stop.current?.abort()} />
          </View>
          {live ? busy.id === 'esquema' ? <MindMap text={live} subject={name} /> : <Markdown text={live} /> : <T size={12} tone="muted">Antes de escribir, el modelo lee tu material (hasta 60 000 letras con OpenCode o Claude Code; 4 500 con el del teléfono, que suele tardar medio minuto o más).</T>}
        </Glass>
      ) : item ? (
        show(item)
      ) : !hayFuentes ? (
        <Glass raised style={{ borderRadius: 22, padding: 16, gap: 10 }}>
          <T weight="semibold" size={16}>Primero agrega una fuente</T>
          <T size={13} tone="muted">El estudio (resúmenes, cuestionarios, tarjetas, presentaciones y el audio con presentadores) se arma con tus fuentes. Agrega un archivo, un texto o un enlace y deja su interruptor encendido.</T>
          {onVerFuentes ? <View style={{ flexDirection: 'row' }}><Pill small primary label="Ir a Fuentes" onPress={onVerFuentes} /></View> : null}
        </Glass>
      ) : (
        <>
          <SectionLabel>¿Qué quieres crear?</SectionLabel>
          <TileGrid
            items={[
              ...ARTIFACTS.map((a) => ({ key: a.id, emoji: a.emoji, label: a.id === 'duo' ? 'Audio con presentadores' : a.label, hint: a.what, onPress: () => start(a) })),
              { key: ANIMADA.id, emoji: ANIMADA.emoji, label: ANIMADA.label, hint: ANIMADA.what, onPress: () => setPanel(panel === 'animada' ? null : 'animada') },
            ]}
          />
          {panel === 'animada' ? (
            <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
              <T weight="semibold">🎞 Explicación animada</T>
              <T size={12} tone="muted">Una página animada (o en 3D) sobre tus fuentes, hecha por el agente elegido en «Estudia con…» (OpenCode o Claude Code) con las habilidades de animación. La primera vez las instala junto con Chromium (≈ 300 MB). Tarda unos minutos y sigue aunque salgas de la app.</T>
              <TextField value={verAnimar} onChange={setVerAnimar} multiline label="Qué quieres ver animado (opcional)" placeholder="Por ejemplo: cómo viaja un impulso por la neurona" />
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Chip label="Que elija el agente" soft={habilidad !== null} onPress={() => setHabilidad(null)} />
                {HABILIDADES_ANIMACION.map((h) => (
                  <Chip key={h} label={`${h} · ${PARA_QUE[h]}`} soft={habilidad !== h} onPress={() => setHabilidad(h)} />
                ))}
              </View>
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label="Crear la animación" onPress={() => void animar()} />
              </View>
            </Glass>
          ) : null}
          {panel === 'duo' ? (
            <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
              <T weight="semibold">🎙️ Audio con presentadores</T>
              <T size={12} tone="muted">Un podcast sobre tus fuentes, escrito por el modelo elegido para el cuaderno. Se escucha al momento y, con «💾 Guardar podcast», queda como archivo con las voces naturales del teléfono. Elige cuántas voces y cómo es cada una.</T>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4].map((n) => (
                  <Chip key={n} label={`${n} ${n === 1 ? 'voz' : 'voces'}`} soft={hostCount !== n} onPress={() => setHostCount(n)} />
                ))}
              </View>
              {hosts.map((h) => (
                <TextField key={h} value={profiles[h] ?? ''} onChange={(v) => setProfiles({ ...profiles, [h]: v })} label={`${h} (personalidad, opcional)`} placeholder={h === 'Ana' ? 'curiosa y entusiasta' : h === 'Luis' ? 'técnico y calmado' : 'escéptico, hace preguntas difíciles'} />
              ))}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {DUO_LENGTHS.map((l) => (
                  <Chip key={l.id} label={l.label} soft={duoLength !== l.id} onPress={() => setDuoLength(l.id)} />
                ))}
              </View>
              <TextField value={focus} onChange={setFocus} label="En qué enfocarse (opcional)" placeholder="Por ejemplo: lo más difícil para un examen" />
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label="Crear el audio" onPress={() => void make(ARTIFACTS.find((a) => a.id === 'duo')!)} />
              </View>
            </Glass>
          ) : null}
          {panel === 'libre' ? (
            <Glass raised style={{ borderRadius: 20, padding: 14, gap: 10 }}>
              <T weight="semibold">💬 Pídele lo que quieras</T>
              <TextField value={request} onChange={setRequest} multiline label="Tu petición" placeholder="Por ejemplo: compara los dos autores en una lista de pros y contras" />
              <View style={{ flexDirection: 'row' }}>
                <Pill small primary label="Crear" onPress={() => void make(ARTIFACTS.find((a) => a.id === 'libre')!)} />
              </View>
            </Glass>
          ) : null}
          <T size={11} tone="muted">Lo escribe el modelo elegido para este cuaderno (arriba): puede equivocarse, compruébalo con tu material.</T>
          {saved.length ? (
            <>
              <SectionLabel>Creado en este cuaderno</SectionLabel>
              <Group>
                {saved.map((s, i) => (
                  <Item key={s.id} first={i === 0} icon="note" title={`${kindOf(s.kind)?.emoji ?? '📄'} ${s.title}`} subtitle={`${s.auto ? 'Automático · ' : ''}${dayLabel(s.at)} · ${s.sources.length} ${s.sources.length === 1 ? 'fuente' : 'fuentes'}`} onPress={() => setOpenId(s.id)} />
                ))}
              </Group>
            </>
          ) : null}
        </>
      )}
      {decks[deckId] && !busy && !item ? (
        <Group>
          <Item first icon="spark" title={`Repasar las tarjetas (${decks[deckId]!.cards.length})`} subtitle="Repaso espaciado" onPress={() => setReview(true)} />
        </Group>
      ) : null}
    </View>
  );
}
