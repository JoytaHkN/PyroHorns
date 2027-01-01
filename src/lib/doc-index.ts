/** Añadir documentos: leerlos, partirlos y calcular el vector de cada fragmento (en el teléfono). */
import { Platform } from 'react-native';
import { Directory, File } from 'expo-file-system';
import { embedFree, embedTexts, pdfPageTexts, readDocument } from '@pyrohorns/llama';
import { modelById } from '@/data/models';
import { desktop } from '@/lib/desktop';
import { chunksOfDoc, useChat, uid } from '@/store/chat';
import { keepWorking } from './background';
import {
  EMBED_MODEL_ID,
  MAX_CHUNKS,
  bestChunks,
  chunkPages,
  chunkText,
  cleanText,
  exportLibrary,
  kindOf,
  packVector,
  parseLibrary,
  NEEDS_OCR,
  planFiles,
  type Candidate,
  type Doc,
  type DocChunk,
  type Piece,
} from './documents';
import { locateModel } from './native';
import { pickDocuments } from './pick';
import { ocrInstalled, recognizePdf } from './ocr';

/** Archivos como mucho por carpeta: más tardaría horas. */
const MAX_FILES = 2000;
const MAX_LIBRARY_BYTES = 80 * 1024 * 1024;

/** Ruta del modelo de búsqueda, o null si falta descargarlo. */
export const embedModelPath = () => locateModel(modelById(EMBED_MODEL_ID).file);

export async function embed(texts: string[]): Promise<number[][]> {
  const model = embedModelPath();
  // En el escritorio los vectores los da un segundo `llama-server` (desktop-tauri/src/embeddings.rs).
  if (!model || (Platform.OS !== 'android' && !desktop)) throw new Error('Falta el modelo de búsqueda (Mis documentos → Descargar).');
  return embedTexts(model, texts, 4);
}

export interface Picked extends Candidate {
  uri: string;
}

const picked = (file: File): Picked => ({ name: file.name, uri: file.uri, source: file.uri, stamp: `${file.size ?? 0}:${file.modificationTime ?? 0}` });

/** Uno o varios archivos (también de Google Drive u otros gestores); vacío si se canceló. */
export async function pickFiles(): Promise<Picked[]> {
  // La copia de la caché cambia de ruta cada vez: «el mismo archivo» se reconoce por nombre, tamaño y fecha.
  return (await pickDocuments({ multiple: true })).map((d) => ({ name: d.name, uri: d.uri, source: `${d.name}|${d.size}|${d.modified}`, stamp: `${d.size}:${d.modified}` }));
}

/** Una carpeta y todo lo que tiene dentro (sin las ocultas); null si se canceló. */
export async function pickFolderFiles(): Promise<{ name: string; files: Picked[] } | null> {
  let root: Directory;
  try {
    root = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  const files: Picked[] = [];
  const pending: Directory[] = [root];
  while (pending.length && files.length < MAX_FILES) {
    let entries: (Directory | File)[] = [];
    try {
      entries = pending.shift()!.list();
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      if (e instanceof Directory) pending.push(e);
      else if (files.length < MAX_FILES) files.push(picked(e));
    }
  }
  return { name: root.name, files };
}

interface NewDoc {
  name: string;
  library?: string;
  scope?: 'library' | 'notebook';
  source?: string;
  stamp?: string;
  id?: string;
}

/** Parte y calcula un texto y lo guarda. `progress` va de 0 a 1. */
async function indexText(meta: NewDoc, text: string, progress: (done: number) => void, stopped: () => boolean, pages?: readonly string[]): Promise<boolean> {
  // P061: de un PDF, página a página, para que la cita diga y abra la página.
  const pieces: Piece[] = (pages?.length ? chunkPages(pages) : chunkText(text).map((t) => ({ text: t }))).slice(0, MAX_CHUNKS);
  if (!pieces.length) throw new Error('sin texto (¿es una foto escaneada?)');
  const { id = uid(), ...rest } = meta;
  const chunks: DocChunk[] = [];
  for (let i = 0; i < pieces.length; i += 4) {
    if (stopped()) return false;
    const batch = pieces.slice(i, i + 4);
    const vectors = await embed(batch.map((p) => p.text));
    batch.forEach((piece, j) => chunks.push({ docId: id, pos: i + j, text: piece.text, vec: packVector(vectors[j]!), ...(piece.page ? { page: piece.page } : {}) }));
    progress(Math.min(1, (i + 4) / pieces.length));
  }
  save({ ...rest, id }, chunks);
  return true;
}

function save(meta: NewDoc & { id: string }, chunks: DocChunk[]) {
  const old = useChat.getState().docs.find((d) => d.id === meta.id);
  const doc: Doc = { ...meta, scope: meta.scope ?? 'library', active: old?.active ?? true, chunks: chunks.length, createdAt: old?.createdAt ?? Date.now() };
  useChat.getState().saveDoc(doc, chunks);
}

/**
 * El texto de un PDF. Primero el camino rápido (el texto que ya trae). Si no trae casi nada, o es demasiado grande para cargarlo
 * entero (un libro escaneado pesa mucho), se pasa página a página reconociendo las fotos.
 */
async function readPdf(
  file: Picked,
  progress: (part: number, label: string) => void,
  stopped: () => boolean,
  report: Report,
): Promise<{ text: string; ocr: boolean; pages?: string[] } | null> {
  // P061: primero página a página (así cada fragmento sabe su página); si falla, el texto entero como antes.
  let quick = '';
  let paged = false;
  try {
    const pages = (await pdfPageTexts(file.uri)).map((p) => cleanText('pdf', p));
    quick = pages.filter(Boolean).join('\n\n');
    paged = true;
    if (quick.length >= 200) return { text: quick, ocr: false, pages };
  } catch {
    // sigue por el camino de siempre
  }
  if (!paged) {
    try {
      quick = cleanText('pdf', await readDocument(file.uri, 'pdf'));
    } catch (e) {
      if (!(e instanceof Error && /demasiado grande/i.test(e.message))) throw e;
    }
  }
  if (quick.length >= 200) return { text: quick, ocr: false };
  if (!ocrInstalled()) throw new Error(NEEDS_OCR);
  const label = file.name;
  const result = await recognizePdf(file.uri, (part, what) => progress(part, `${label} · ${what}`), stopped);
  if (!result) return null;
  if (result.unreadable) report.notes.push(`${file.name}: ${result.unreadable} páginas salieron ilegibles y se omitieron.`);
  if (result.truncated) report.notes.push(`${file.name}: solo se leyó el principio (límite de ${MAX_CHUNKS} fragmentos).`);
  if (!result.recognized && !quick) throw new Error('no se pudo reconocer ninguna página (¿muy borrosas o torcidas?).');
  // Las páginas reconocidas ya incluyen las que traían texto: así no se repite ese texto y cada fragmento sabe su página.
  const pages = result.pageTexts.map((p) => cleanText('pdf', p));
  return { text: pages.filter(Boolean).join('\n\n'), ocr: true, pages };
}

export interface Report {
  /** Avisos de documentos que sí se añadieron pero no completos. */
  notes: string[];
  added: number;
  same: number;
  unsupported: number;
  failed: string[];
  stopped: boolean;
}

export type Progress = (done: number, total: number, name: string) => void;

/**
 * Lee los archivos a una biblioteca (o sueltos). Cada uno se guarda al terminar: al repetir se continúa donde quedó.
 * `scope` dice si es una biblioteca RAG de consulta general (por defecto) o la fuente de un Cuaderno.
 */
export async function addFiles(files: Picked[], library: string, progress: Progress, stopped: () => boolean, scope: 'library' | 'notebook' = 'library'): Promise<Report> {
  const plan = planFiles(useChat.getState().docs.filter((d) => (d.scope ?? 'library') === scope), library, files);
  const report: Report = { notes: [], added: 0, same: plan.same, unsupported: plan.unsupported, failed: [], stopped: false };
  const done = keepWorking('Leyendo documentos…');
  try {
    for (const [i, { file, id }] of plan.read.entries()) {
      if (stopped()) break;
      progress(i, plan.read.length, file.name);
      try {
        const kind = kindOf(file.name)!;
        const read = kind === 'pdf' ? await readPdf(file, (part, label) => progress(i + part * 0.5, plan.read.length, label), stopped, report) : { text: cleanText(kind, await readDocument(file.uri, kind)), ocr: false };
        if (!read) break; // se pidió detener durante el reconocimiento
        const meta = { name: file.name, source: file.source, stamp: file.stamp, scope, ...(library ? { library } : {}), ...(id ? { id } : {}) };
        // Un PDF escaneado gasta la primera mitad de la barra en reconocer y la segunda en indexar.
        const indexed = (part: number) => progress(i + (read.ocr ? 0.5 + part / 2 : part), plan.read.length, file.name);
        if (await indexText(meta, read.text, indexed, stopped, 'pages' in read ? read.pages : undefined)) report.added++;
      } catch (e) {
        report.failed.push(`${file.name}: ${e instanceof Error ? e.message : 'no se pudo leer'}`);
      }
    }
  } finally {
    report.stopped = stopped();
    done();
    void embedFree().catch(() => {});
  }
  return report;
}

/** Carga una biblioteca ya hecha (de la app o JSON/JSONL de otro programa). Devuelve null si se canceló. */
export async function importLibrary(progress: Progress, stopped: () => boolean): Promise<(Report & { library: string }) | null> {
  const [picked] = await pickDocuments();
  if (!picked) return null;
  const file = new File(picked.uri);
  if ((file.size ?? 0) > MAX_LIBRARY_BYTES) throw new Error('La biblioteca pasa de 80 MB.');
  const { name: library, docs } = parseLibrary(file.name, await file.text());
  const report = { notes: [] as string[], added: 0, same: 0, unsupported: 0, failed: [] as string[], stopped: false, library };
  const done = keepWorking('Cargando una biblioteca…');
  try {
    for (const [i, d] of docs.entries()) {
      if (stopped()) break;
      progress(i, docs.length, d.name);
      const source = `import:${library}/${d.name}`;
      const stamp = String(d.chunks?.length ?? d.text?.length ?? 0);
      const old = useChat.getState().docs.find((x) => x.library === library && (x.scope ?? 'library') === 'library' && x.source === source);
      if (old?.stamp === stamp) {
        report.same++;
        continue;
      }
      const meta = { name: d.name, library, scope: 'library' as const, source, stamp, id: old?.id ?? uid() };
      try {
        if (d.chunks) {
          save(meta, d.chunks.map((c, pos) => ({ docId: meta.id, pos, text: c.text, vec: c.vec })));
          report.added++;
        } else if (await indexText(meta, d.text!, (part) => progress(i + part, docs.length, d.name), stopped)) report.added++;
      } catch (e) {
        report.failed.push(`${d.name}: ${e instanceof Error ? e.message : 'no se pudo cargar'}`);
      }
    }
  } finally {
    report.stopped = stopped();
    done();
    void embedFree().catch(() => {});
  }
  return report;
}

/** Guarda la biblioteca, con sus vectores, en la carpeta que se elija. Devuelve el nombre del archivo, o null si se canceló. */
export async function saveLibrary(name: string, docs: Doc[]): Promise<string | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  const full = [];
  for (const d of docs) full.push({ name: d.name, chunks: (await chunksOfDoc(d.id)).map((c) => ({ text: c.text, vec: c.vec })) });
  const fileName = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'biblioteca'}.pyro.json`;
  await folder.createFile(fileName, 'application/json').write(exportLibrary(name, full));
  return fileName;
}

export interface Found {
  doc: string;
  text: string;
  score: number;
  /** P061: para abrir el documento en su página desde la cita. */
  docId?: string;
  page?: number;
}

/** Para cada tema, los fragmentos del Cuaderno de la asignatura que lo tratan (solo si de verdad se parecen). */
export async function matchTopics(library: string, topics: string[], top = 2): Promise<Found[][]> {
  const docs = useChat.getState().docs.filter((d) => (d.library ?? '') === library && d.scope === 'notebook');
  const chunks: DocChunk[] = [];
  for (const d of docs) chunks.push(...(await chunksOfDoc(d.id)));
  if (!chunks.length) return topics.map(() => []);
  try {
    const vectors = await embed(topics);
    return vectors.map((vector) => bestChunks(vector, chunks, top).map((c) => ({ doc: docs.find((d) => d.id === c.docId)?.name ?? 'documento', text: c.text, score: c.score })));
  } finally {
    void embedFree().catch(() => {});
  }
}

/**
 * Prueba de una biblioteca o de un Cuaderno: los fragmentos que mejor responden a la pregunta, con su parecido (aunque no
 * lleguen al mínimo). `scope` evita que una biblioteca y un Cuaderno con el mismo nombre mezclen sus fragmentos.
 */
export async function searchLibrary(library: string, question: string, top = 3, onlyActive = false, skip: ReadonlySet<string> = new Set(), scope: 'library' | 'notebook' = 'library', min = -1): Promise<Found[]> {
  const docs = useChat.getState().docs.filter((d) => (d.library ?? '') === library && (d.scope ?? 'library') === scope && (!onlyActive || d.active) && !skip.has(d.id));
  const chunks: DocChunk[] = [];
  for (const d of docs) chunks.push(...(await chunksOfDoc(d.id)));
  if (!chunks.length) return [];
  try {
    const [vector] = await embed([question]);
    return bestChunks(vector!, chunks, top, min).map((c) => ({ doc: docs.find((d) => d.id === c.docId)?.name ?? 'documento', text: c.text, score: c.score, docId: c.docId, ...(c.page ? { page: c.page } : {}) }));
  } finally {
    void embedFree().catch(() => {});
  }
}
