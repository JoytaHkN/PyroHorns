/** Fuentes nuevas de un cuaderno: texto pegado y enlace web; y la guía de cada fuente. */
import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { TextField } from '@/components/finanzas/ui';
import { Glass } from '@/components/glass';
import { Chip, Pill } from '@/components/premium';
import { T } from '@/components/text';
import { guidePrompt, isWebUrl, parseOverview, webText } from '@/lib/cuaderno';
import { embedModelPath } from '@/lib/doc-index';
import type { Doc } from '@/lib/documents';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact, pickContext } from '@/lib/estudio';
import { errorSummary } from '@/lib/log';
import { addMaterial } from '@/lib/materia-import';
import { chunksOfDoc } from '@/store/chat';
import { bookOf, useCuadernos } from '@/store/cuadernos';

const safe = (t: string) => t.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Fuente';

/** Añadir un texto pegado o una página web como fuente. */
export function AddText({ library }: { library: string }) {
  const [mode, setMode] = useState<'texto' | 'enlace' | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (name: string, body: string, source: string) => {
    if (!embedModelPath()) return Alert.alert('Falta el modelo de búsqueda', 'Se descarga al crear el primer cuaderno.');
    const file = new File(Paths.cache, `fuente-${Date.now()}.txt`);
    file.write(body);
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

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="📋 Pegar texto" soft={mode !== 'texto'} onPress={() => setMode(mode === 'texto' ? null : 'texto')} />
        <Chip label="🔗 Enlace web" soft={mode !== 'enlace'} onPress={() => setMode(mode === 'enlace' ? null : 'enlace')} />
      </View>
      {mode === 'texto' ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextField value={title} onChange={setTitle} label="Título (opcional)" placeholder="Apuntes de la clase 3" />
          <TextField value={text} onChange={setText} multiline label="Texto" placeholder="Pega aquí lo que quieres usar como fuente" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill small primary label="Añadir" onPress={() => void addPasted()} />
            {busy ? <ActivityIndicator /> : null}
          </View>
        </Glass>
      ) : null}
      {mode === 'enlace' ? (
        <Glass raised style={{ borderRadius: 20, padding: 12, gap: 10 }}>
          <TextField value={url} onChange={setUrl} label="Dirección de la página" placeholder="https://…" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pill small primary label="Traer la página" onPress={() => void addLink()} />
            {busy ? <ActivityIndicator /> : null}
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
      const raw = await longAnswer(guidePrompt(doc.name, pickContext(texts, 3500)), { maxChars: 1200 });
      if (raw === null) throw new Error('La guía la escribe un modelo local: elige uno en el selector del chat.');
      const guide = parseOverview(cleanArtifact(raw));
      if (!guide.summary && !guide.topics.length) throw new Error('El modelo no devolvió nada. Prueba otra vez.');
      useCuadernos.getState().patch(library, (b) => ({ guides: { ...b.guides, [doc.id]: { ...guide, at: Date.now() } } }));
    } catch (e) {
      Alert.alert('No se pudo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };
  return { guides, busy, make };
}
