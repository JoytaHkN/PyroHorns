/** Reconocimiento de texto de PDF escaneados y de imágenes adjuntas: el idioma se baja una vez y todo corre en el teléfono. */
import { Directory, File, Paths } from 'expo-file-system';
import { fileSha256, ocrClose, ocrImage, ocrPage, pdfPageTexts } from '@pyrohorns/llama';
import type { ImageText } from './attachments';
import { OCR_DATA, OCR_LANGUAGE, OCR_TEXT_LIMIT, blankPages, usablePage } from './documents';
import { readImageTexts } from './imagen-texto';
import { plainPath } from './model-files';
import { downloadWithProgress } from './transfer';

/** Carpeta que contiene `tessdata/` (lo que pide Tesseract). */
export const dataDir = () => `${plainPath(Paths.document.uri)}/ocr`;
const dataFile = () => new File(`file://${dataDir()}/tessdata/${OCR_LANGUAGE}.traineddata`);

export const ocrInstalled = (): boolean => dataFile().exists && (dataFile().size ?? 0) === OCR_DATA.bytes;

/** Baja el idioma y comprueba su huella; si no coincide, lo borra y no lo usa (S12-B). */
export async function installOcr(): Promise<void> {
  new Directory(`file://${dataDir()}/tessdata`).create({ intermediates: true, idempotent: true });
  const target = plainPath(dataFile().uri);
  if (!(await downloadWithProgress(OCR_DATA.url, target, 'Descargando el reconocimiento de texto', OCR_DATA.bytes))) throw new Error('No se pudo descargar el reconocimiento de texto.');
  if ((await fileSha256(target)) !== OCR_DATA.sha256) {
    dataFile().delete();
    throw new Error('La descarga no coincide con la huella esperada: no se instala.');
  }
}

export interface Recognized {
  text: string;
  pages: number;
  /** Páginas reconocidas con confianza suficiente. */
  recognized: number;
  /** Páginas con poca confianza: se omiten en vez de guardar texto sin sentido. */
  unreadable: number;
  /** Se dejó de reconocer porque ya hay texto de sobra para el tope del documento. */
  truncated: boolean;
}

/**
 * El texto de un PDF página a página: el que ya tiene y, donde la página es una foto, el reconocido. `progress` recibe de 0 a 1 y
 * qué página va. Devuelve null si se pidió detener.
 */
export async function recognizePdf(
  uri: string,
  progress: (done: number, label: string) => void,
  stopped: () => boolean,
): Promise<Recognized | null> {
  try {
    const pages = await pdfPageTexts(uri);
    const blank = blankPages(pages);
    const out = [...pages];
    const result: Recognized = { text: '', pages: pages.length, recognized: 0, unreadable: 0, truncated: false };
    let length = pages.reduce((n, t) => n + t.length, 0);
    for (const [k, page] of blank.entries()) {
      if (stopped()) return null;
      if (length >= OCR_TEXT_LIMIT) {
        result.truncated = true;
        break;
      }
      progress(k / blank.length, `reconociendo la página ${page + 1} de ${pages.length}`);
      const r = await ocrPage(uri, page, dataDir(), OCR_LANGUAGE);
      if (usablePage(r.text, r.confidence)) {
        out[page] = r.text;
        length += r.text.length;
        result.recognized++;
      } else result.unreadable++;
    }
    result.text = out.join('\n\n');
    return result;
  } finally {
    void ocrClose().catch(() => {});
  }
}

/**
 * El texto de las imágenes adjuntas al chat del Taller (rutas del teléfono), para los agentes que no las ven. Si el idioma no está,
 * se baja una vez. No lanza: cada imagen trae su texto o el motivo por el que no lo hay.
 */
export const readAttachedImages = (files: { name: string; path: string }[], progress?: (label: string) => void): Promise<ImageText[]> =>
  readImageTexts(
    files,
    { installed: ocrInstalled, install: installOcr, recognize: (path) => ocrImage(`file://${path}`, dataDir(), OCR_LANGUAGE), close: ocrClose },
    progress,
  );
