/**
 * Imágenes adjuntas al chat del Taller para los agentes que no las ven (OpenCode con un modelo de solo texto, DeepSeek, los locales
 * y los de la nube): la app lee su texto con el OCR (Tesseract) que ya trae para el Escáner y los PDF, y lo añade al mensaje.
 * Aquí, la parte que decide y no toca el teléfono: el motor se recibe de fuera (`ocr.ts` lo conecta) y así se puede probar.
 */
import { ATTACH_DIR, agentSeesImages, cleanImageText, imageAttachments, imageTextBlock, readsBlock, videoAttachments, type ImageText } from './attachments';
import { MIN_OCR_CONFIDENCE } from './documents';

/** Lo más que se espera por una imagen: una foto enorme no deja el mensaje esperando para siempre. */
export const IMAGE_OCR_TIMEOUT_MS = 40_000;
/** Menos letras o cifras que estas: es ruido (manchas, bordes), no texto. Una captura corta («Error 404») sí pasa. */
export const MIN_IMAGE_CHARS = 6;

/** Lo que hace falta del reconocimiento de texto. */
export interface OcrEngine {
  installed: () => boolean;
  install: () => Promise<void>;
  recognize: (path: string) => Promise<{ text: string; confidence: number }>;
  close: () => Promise<void>;
}

/** ¿Vale lo reconocido? Poca confianza o casi sin letras es ruido. */
export function usableImageText(text: string, confidence: number): boolean {
  const chars = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  return confidence >= MIN_OCR_CONFIDENCE && chars >= MIN_IMAGE_CHARS;
}

const reason = (e: unknown): string => (e instanceof Error && e.message ? e.message : String(e)).replace(/\s+/g, ' ').slice(0, 120);

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('tardó demasiado')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Para leer los fotogramas de un video: otra etiqueta de progreso y parar a medias (tope de tiempo o «Enviar ya»). */
export interface ReadOptions {
  label?: (index: number, total: number) => string;
  /** Si devuelve true, las imágenes que faltan no se leen (traen el motivo `STOPPED_WHY`). */
  stopped?: () => boolean;
}
export const STOPPED_WHY = 'no se leyó (se acabó el tiempo de lectura o se pidió enviar ya)';

/**
 * El texto de cada imagen, en el mismo orden. Nunca lanza: si el idioma no se puede instalar o una imagen falla, esa imagen trae el
 * motivo (`why`) y el mensaje sale igual; así el agente sabe que no hay OCR que buscar y no insiste.
 */
export async function readImageTexts(
  files: { name: string; path: string }[],
  engine: OcrEngine,
  progress: (label: string) => void = () => {},
  timeoutMs = IMAGE_OCR_TIMEOUT_MS,
  options: ReadOptions = {},
): Promise<ImageText[]> {
  if (!files.length) return [];
  if (!engine.installed()) {
    progress('Instalando el lector de texto (una sola vez)…');
    try {
      await engine.install();
    } catch (e) {
      return files.map((f) => ({ name: f.name, text: null, why: `no se pudo instalar el OCR de la app (${reason(e)})` }));
    }
  }
  const out: ImageText[] = [];
  try {
    for (const [i, f] of files.entries()) {
      if (options.stopped?.()) {
        out.push({ name: f.name, text: null, why: STOPPED_WHY });
        continue;
      }
      progress(options.label ? options.label(i, files.length) : files.length > 1 ? `Leyendo el texto de la imagen ${i + 1} de ${files.length}…` : 'Leyendo el texto de la imagen…');
      try {
        const read = await withTimeout(engine.recognize(f.path), timeoutMs);
        const text = usableImageText(read.text, read.confidence) ? cleanImageText(read.text) : '';
        out.push(text ? { name: f.name, text } : { name: f.name, text: null, why: 'sin texto que se pueda leer (es una foto o el texto no se distingue)' });
      } catch (e) {
        out.push({ name: f.name, text: null, why: `no se pudo leer (${reason(e)})` });
      }
    }
  } finally {
    void engine.close().catch(() => {});
  }
  return out;
}

/**
 * Lo leído de las imágenes y los videos de un pedido ya enviado (el relevo de Claude Code al agotar su cupo lo pasa a otro agente),
 * listo para ir en su mensaje (formato de `readsBlock`); vacío si no hay nada que leer. Las imágenes se saltan si el agente que sigue
 * las ve por sí mismo; los videos no (ningún agente los abre). `root` es la carpeta del proyecto como la ve el teléfono y `read` lee
 * los adjuntos (`readAttachedImages`: a un video le devuelve su apartado ya armado en `video`).
 */
export async function imageTextsOfRequest(
  request: string,
  agent: string,
  viaProxy: boolean,
  root: string,
  read: (files: { name: string; path: string }[]) => Promise<ImageText[]>,
): Promise<string> {
  const images = agentSeesImages(agent, viaProxy) ? [] : imageAttachments(request);
  const videos = videoAttachments(request);
  if (!images.length && !videos.length) return '';
  const reads = await read([...images, ...videos].map((name) => ({ name, path: `${root}/${ATTACH_DIR}/${name}` })));
  const imageReads = reads.filter((r) => images.includes(r.name));
  const videoParts = videos.map((name) => reads.find((r) => r.name === name)?.video ?? `[${ATTACH_DIR}/${name}] no se pudo leer el video`);
  return readsBlock(imageReads.length ? imageTextBlock(imageReads) : '', videoParts.join('\n\n'));
}
