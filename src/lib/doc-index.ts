/** Añadir un documento: leerlo, partirlo y calcular el vector de cada fragmento (en el teléfono). */
import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { embedFree, embedTexts, readDocument } from '@pyrohorns/llama';
import { modelById } from '@/data/models';
import { useChat, uid } from '@/store/chat';
import { keepWorking } from './background';
import { EMBED_MODEL_ID, MAX_CHUNKS, chunkText, cleanText, kindOf, packVector, type Doc, type DocChunk } from './documents';
import { locateModel } from './native';

/** Ruta del modelo de búsqueda, o null si falta descargarlo. */
export const embedModelPath = () => locateModel(modelById(EMBED_MODEL_ID).file);

export async function embed(texts: string[]): Promise<number[][]> {
  const model = embedModelPath();
  if (!model || Platform.OS !== 'android') throw new Error('Falta el modelo de búsqueda (Mis documentos → Descargar).');
  return embedTexts(model, texts, 4);
}

/** Abre el selector y añade el documento elegido. `progress` va de 0 a 1. Devuelve null si se canceló. */
export async function addDocument(progress: (done: number) => void): Promise<Doc | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['*/*'] });
  if (picked.canceled || !picked.result) return null;
  const file = picked.result;
  const kind = kindOf(file.name);
  if (!kind) throw new Error('Formato no admitido: usa PDF, Word (.docx), EPUB, HTML o texto.');
  const done = keepWorking('Leyendo un documento…');
  try {
    const pieces = chunkText(cleanText(kind, await readDocument(file.uri, kind))).slice(0, MAX_CHUNKS);
    if (!pieces.length) throw new Error('No encontré texto (¿es un PDF escaneado como foto?).');
    const doc: Doc = { id: uid(), name: file.name, active: true, chunks: pieces.length, createdAt: Date.now() };
    const chunks: DocChunk[] = [];
    for (let i = 0; i < pieces.length; i += 4) {
      const batch = pieces.slice(i, i + 4);
      const vectors = await embed(batch);
      batch.forEach((text, j) => chunks.push({ docId: doc.id, pos: i + j, text, vec: packVector(vectors[j]!) }));
      progress(Math.min(1, (i + 4) / pieces.length));
    }
    useChat.getState().saveDoc(doc, chunks);
    return doc;
  } finally {
    done();
    void embedFree().catch(() => {});
  }
}
