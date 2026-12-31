/** Fuentes nuevas de un cuaderno: texto pegado y enlace web; y la guía de cada fuente. */
import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import { View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { guidePrompt, isWebUrl, parseOverview, TRANSFORMS, transformPrompt, webText } from '@/lib/cuaderno';
import { searchDuckDuckGo, type SearchResult } from '@/lib/web-search';
import { embedModelPath } from '@/lib/doc-index';
import type { Doc } from '@/lib/documents';
import { longAnswer } from '@/lib/engine';
import { conEstudio, opcionesTurno } from '@/lib/estudio-run';
import { cleanArtifact, pickContext } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { addMaterial } from '@/lib/materia-import';
import { chunksOfDoc } from '@/store/chat';
import { bookOf, useCuadernos } from '@/store/cuadernos';
import { Spinner } from '@/components/spinner';

const safe = (t: string) => t.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Fuente';

/** Añadir un texto pegado o una página web como fuente. */
export function AddText({ library }: { library: string }) {
  const [mode, setMode] = useState<'texto' | 'enlace' | 'buscar' | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (name: string, body: string, source: string) => {
    if (!embedModelPath()) return Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear el primer cuaderno.');
    const file = new File(Paths.cache, `fuente-${Date.now()}.txt`);
    await file.write(body);
    const report = await addMaterial(library, [{ name: `${name}.txt`, uri: file.uri, source, stamp: String(body.length) }], () => {}, () => false);
    Alert.alert('Fuente', report.added ? `«${name}» ya es una fuente del cuaderno.` : report.same ? 'Esa fuente ya estaba.' : report.failed.join('\n') || 'No se pudo añadir.');
    if (report.added) {
      setMode(null);
      setTitle('');
      setText('');
      setUrl('');
    }
  };
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(false);
    }
  };
  const addPasted = () => run(async () => {
    if (text.trim().length < 20) return void Alert.alert('Texto muy corto', 'Pega al menos un párrafo.');
    await add(safe(title || text.trim().split('\n')[0]!), text.trim(), `texto:${text.length}:${title}`);
  });
  const addLink = () => run(async () => {
    if (!isWebUrl(url)) return void Alert.alert('Enlace no válido', 'Pega una dirección que empiece con https://');
    const res = await fetch(url.trim());
    if (!res.ok) throw new Error(`La página respondió ${res.status}.`);
    const page = webText(await res.text());
    if (page.text.length < 200) throw new Error('No encontré texto en esa página (puede cargarse con JavaScript o pedir iniciar sesión).');
    await add(safe(page.title || new URL(url.trim()).hostname), `${page.title}\n${url.trim()}\n\n${page.text}`.slice(0, 200_000), `web:${url.trim()}`);
  });

  const find = () => run(async () => {
    if (query.trim().length < 3) return void Alert.alert('Falta qué buscar', 'Escribe unas palabras.');
    setChosen([]);
    setResults(await searchDuckDuckGo(query));
  });
  const addChosen = () => run(async () => {
    let added = 0;
    const failed: string[] = [];
    for (const link of chosen) {
      try {
        const res = await fetch(link);
        if (!res.ok) throw new Error(String(res.status));
        const page = webText(await res.text());
        if (page.text.length < 200) throw new Error('sin texto');
        const file = new File(Paths.cache, `fuente-${Date.now()}-${added}.txt`);
        await file.write(`${page.title}\n${link}\n\n${page.text}`.slice(0, 200_000));
        const report = await addMaterial(library, [{ name: `${safe(page.title || new URL(link).hostname)}.txt`, uri: file.uri, source: `web:${link}`, stamp: String(page.text.length) }], () => {}, () => false);
        added += report.added;
      } catch {
        failed.push(new URL(link).hostname);
      }
    }
    Alert.alert('Desde la web', `${added} páginas añadidas${failed.length ? `. No se pudieron traer: ${failed.join(', ')}` : ''}.`);
    if (added) {
      setResults(null);
      setChosen([]);
      setMode(null);
    }
  });

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="🔎 Buscar en la web" soft={mode !== 'buscar'} onPress={() => setMode(mode === 'buscar' ? null : 'buscar')} />
        <Chip label="📋 Pegar texto" soft={mode !== 'texto'} onPress={() => setMode(mode === 'texto' ? null : 'texto')} />
        <Chip label="🔗 Enlace web" soft={mode !== 'enlace'} onPress={() => setMode(mode === 'enlace' ? null : 'enlace')} />
      </View>
      {mode === 'buscar' ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextField value={query} onChange={setQuery} label="Qué buscar" placeholder="Por ejemplo: fotosíntesis etapas" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill small primary label="Buscar" onPress={() => void find()} />
            {busy ? <Spinner /> : null}
          </View>
          {results?.map((r) => (
            <Chip key={r.url} label={`${chosen.includes(r.url) ? '✓ ' : ''}${r.title}`} soft={!chosen.includes(r.url)} onPress={() => setChosen((c) => (c.includes(r.url) ? c.filter((u) => u !== r.url) : [...c, r.url]))} />
          ))}
          {results?.length ? <T size={11} tone="muted">Toca las páginas que quieras usar como fuentes.</T> : null}
          {chosen.length ? <View style={{ flexDirection: 'row' }}><Pill small primary label={`Añadir ${chosen.length}`} onPress={() => void addChosen()} /></View> : null}
          <T size={11} tone="muted">Solo sale la búsqueda (DuckDuckGo); las páginas se bajan una vez para leerlas.</T>
        </Glass>
      ) : null}
      {mode === 'texto' ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextField value={title} onChange={setTitle} label="Título (opcional)" placeholder="Apuntes de la clase 3" />
          <TextField value={text} onChange={setText} multiline label="Texto" placeholder="Pega aquí lo que quieres usar como fuente" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill small primary label="Añadir" onPress={() => void addPasted()} />
            {busy ? <Spinner /> : null}
          </View>
        </Glass>
      ) : null}
      {mode === 'enlace' ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextField value={url} onChange={setUrl} label="Dirección de la página" placeholder="https://…" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill small primary label="Traer la página" onPress={() => void addLink()} />
            {busy ? <Spinner /> : null}
          </View>
          <T size={11} tone="muted">Solo se baja el texto de esa página, una vez. No se envía nada tuyo. Los videos de YouTube no se pueden traer.</T>
        </Glass>
      ) : null}
    </View>
  );
}

/** La guía de una fuente: resumen, temas y preguntas. Se escribe una vez y se guarda. */
export function useGuide(library: string) {
  const books = useCuadernos((s) => s.books);
  const [busy, setBusy] = useState<string | null>(null);
  const guides = bookOf(books, library).guides;
  const make = async (doc: Doc) => {
    if (busy) return;
    setBusy(doc.id);
    try {
      const texts = (await chunksOfDoc(doc.id)).map((c) => c.text);
      if (!texts.length) throw new Error('Esa fuente no tiene texto.');
      // P061 (D): con el modelo elegido para el cuaderno; un agente lee más de la fuente.
      const { valor: raw } = await conEstudio(library, (t) => longAnswer(guidePrompt(doc.name, pickContext(texts, Math.min(t.contexto, 20_000))), { maxChars: 1200, ...opcionesTurno(t) }));
      const guide = parseOverview(cleanArtifact(raw));
      if (!guide.summary && !guide.topics.length) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
      useCuadernos.getState().patch(library, (b) => ({ guides: { ...b.guides, [doc.id]: { ...guide, at: Date.now() } } }));
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };
  const [working, setWorking] = useState<string | null>(null);
  /** Aplica una transformación a una fuente y guarda el resultado como «idea» de esa fuente. */
  const transform = async (doc: Doc, id: string) => {
    const t = TRANSFORMS.find((x) => x.id === id);
    if (!t || working) return;
    setWorking(`${doc.id}:${id}`);
    try {
      const texts = (await chunksOfDoc(doc.id)).map((c) => c.text);
      if (!texts.length) throw new Error('Esa fuente no tiene texto.');
      const { valor: raw } = await conEstudio(library, (m) => longAnswer(transformPrompt(doc.name, pickContext(texts, Math.min(m.contexto, 20_000)), t.ask), { maxChars: 1200, ...opcionesTurno(m) }));
      const text = cleanArtifact(raw);
      if (!text) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
      useCuadernos.getState().patch(library, (b) => ({ insights: { ...b.insights, [doc.id]: [{ id: `${id}-${Date.now()}`, label: t.label, text, at: Date.now() }, ...(b.insights[doc.id] ?? [])].slice(0, 12) } }));
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setWorking(null);
    }
  };
  return { guides, busy, make, transform, working };
}
