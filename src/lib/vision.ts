/**
 * Visión (P77): ver imágenes con un modelo que tenga complemento (mmproj). Parte pura: qué archivos buscar, qué imágenes
 * entiende el motor y los mensajes. La lectura real la hace llama.cpp (mtmd, stb_image: JPG, PNG, BMP, GIF, TGA, PSD, HDR).
 */
import type { LocalModel } from '@/data/models';

/**
 * Archivos de imagen que lee el motor directamente. Antes de verla, Android la reduce y la pasa a JPEG (compilación 245), así que
 * WebP y HEIC también sirven; solo las vectoriales (SVG) no.
 */
const READABLE = /\.(jpe?g|png|bmp|gif|tga|webp|heic|heif)$/i;
const UNREADABLE = /\.(svg)$/i;

export const isReadableImage = (name: string): boolean => READABLE.test(name.trim());
export const isUnreadableImage = (name: string): boolean => UNREADABLE.test(name.trim());

/** El modelo ve imágenes si tiene un complemento de visión. */
export const isVisionModel = (m: LocalModel): boolean => !!m.mmproj;

/**
 * Modelo de imágenes (pedido del usuario, 2026-12-03): va en su propio apartado y no se ofrece para conversar. Se reconoce solo:
 * por su tipo o por el nombre (VL, Vision, MiniCPM-V, LLaVA…), así que los que se añadan caen ahí sin tocar nada.
 */
export function isImageModel(m: Pick<LocalModel, 'id' | 'name' | 'file' | 'kind' | 'cloud'>): boolean {
  if (m.cloud) return false;
  if (m.kind === 'vision') return true;
  // Los que crean imágenes no las miran, aunque se llamen «Realistic Vision».
  if (m.kind === 'imagegen') return false;
  return /(^|[^a-z])(vl|vlm)([^a-z]|$)|vision|minicpm-v|llava|moondream|smolvlm/i.test(`${m.id} ${m.name} ${m.file}`);
}

/**
 * Qué modelo mira una imagen: el del chat si es de imágenes y está listo; si no, el elegido para imágenes; si no, el primero de
 * imágenes que esté listo (con su archivo y su complemento). null si no hay ninguno.
 */
export function pickImageModel(
  activeId: string,
  preferredId: string | null,
  models: LocalModel[],
  ready: (id: string) => boolean,
): string | null {
  const imageModels = models.filter((m) => isImageModel(m) && isVisionModel(m));
  const usable = (id: string | null): id is string => !!id && imageModels.some((m) => m.id === id) && ready(id);
  if (usable(activeId)) return activeId;
  // El elegido a mano puede ser cualquiera con complemento (p. ej. Nemotron Bolt, sin comprobar).
  if (preferredId && models.some((m) => m.id === preferredId && isVisionModel(m)) && ready(preferredId)) return preferredId;
  return imageModels.find((m) => ready(m.id))?.id ?? null;
}

/** Nombre del archivo del complemento según su enlace de descarga. */
export function mmprojFileName(m: LocalModel): string | null {
  const url = m.mmproj?.url;
  if (!url) return null;
  const name = url.split('?')[0]!.split('/').pop() ?? '';
  return name.toLowerCase().endsWith('.gguf') ? name : null;
}

/**
 * Nombres con los que puede estar guardado el complemento, por orden: el original de la descarga y, para MiniCPM-V (cuyo
 * original, `mmproj-model-f16.gguf`, no dice de qué modelo es), el nombre con que se guarda en `APK IA/datasets/mmproj`.
 */
export function mmprojCandidates(m: LocalModel): string[] {
  const name = mmprojFileName(m);
  if (!name) return [];
  const out = [name];
  if (/^mmproj-model-/i.test(name) && /minicpm/i.test(m.id)) out.push(`mmproj-MiniCPM-V-4.7-1B-${name.replace(/^mmproj-model-/i, '')}`);
  return out;
}

export const DEFAULT_IMAGE_QUESTION = 'Describe esta imagen en español, con detalle. Si tiene texto, transcríbelo.';

/** Transcribir el texto de una imagen (V3): el modelo de visión lo lee; sin comentarios para poder guardarlo como nota. */
export const OCR_QUESTION =
  'Transcribe exactamente todo el texto que aparece en esta imagen, en su idioma original y respetando los saltos de línea. Responde solo con el texto, sin comentarios. Si no hay texto, responde: «No hay texto en la imagen».';

/** Pregunta que se envía: la del usuario o la de por defecto. */
export const imageQuestion = (typed: string, ocr = false): string => (ocr ? OCR_QUESTION : typed.trim() || DEFAULT_IMAGE_QUESTION);

/** Lo que se ve en el mensaje del usuario (la imagen no se guarda en la base). */
export const imageMessage = (typed: string, ocr = false): string => `📷 ${ocr ? 'Transcribir el texto' : typed.trim() || 'Imagen adjunta'}`;

export function needsVisionModel(modelName: string): string {
  return `${modelName} no ve imágenes y no hay ningún modelo de imágenes listo (Qwen3-VL o MiniCPM-V con su complemento). Mira Modelos → «Imágenes».`;
}

export function missingMmprojMessage(modelName: string, file: string): string {
  return `Falta el complemento de visión de ${modelName} (${file}). Descárgalo en Modelos → «Descargar complemento de visión» y ponlo junto al modelo.`;
}

export function unreadableImageMessage(name: string): string {
  return `PyroHorns no lee ese formato (${name.split('.').pop()?.toLowerCase() ?? '?'}). Usa una foto (JPG, PNG, WebP, HEIC…).`;
}

/** El modelo no devolvió nada (le pasó a MiniCPM-V en la compilación 244). */
export const emptyVisionAnswer = (modelName: string): string =>
  `${modelName} no devolvió texto sobre esta imagen. Prueba con Qwen3-VL 4B, que sí respondió en las pruebas.`;

/** Mensaje claro para un error del motor al leer la imagen o cargar el complemento. */
export function visionErrorMessage(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const short = text.split('\n')[0]!.replace(/^.*RuntimeException:\s*/, '').trim();
  return `No pude ver la imagen: ${short || 'error del motor'}`;
}
