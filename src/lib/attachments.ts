/** Adjuntos del chat del Taller: se copian al proyecto y se le dice al agente dónde están (los lee con sus herramientas). */
export const ATTACH_DIR = '.pyrohorns/adjuntos';

/**
 * Carpeta del proyecto como la ve el teléfono (la ruta de Debian `/workspace/…` vive en la carpeta de Linux de la app).
 * SOLO para lo que hace la propia app con archivos (expo-file-system). Todo lo que corre DENTRO de Debian (agentes, terminal,
 * comandos) usa la ruta de Debian: ahí la del teléfono es otra carpeta, vacía. Así se le dio a Codex una carpeta sin el repositorio
 * (2026-12-27); `tests/ruta-debian-agentes.test.ts` lo vigila.
 */
export function hostPath(projectPath: string, workspace: string): string {
  return projectPath.startsWith('/workspace') ? `${workspace}${projectPath.slice('/workspace'.length)}` : projectPath;
}

const safeName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '').slice(-80) || 'archivo';

/** Nombre único dentro de la carpeta de adjuntos. */
export const attachName = (name: string, stamp: number) => `${stamp}-${safeName(name)}`;

/** Lo que la app leyó de una imagen adjunta con su OCR: el texto, o el motivo por el que no lo hay (`why`). */
export interface ImageText {
  /** Nombre del archivo dentro de la carpeta de adjuntos. */
  name: string;
  text: string | null;
  why?: string;
  /** Si el adjunto es un video: su apartado ya armado (`videoEntry` de `video-texto.ts`) en vez de texto de OCR. */
  video?: string;
}

/**
 * Claude Code abre las imágenes con su herramienta de lectura (salvo que pase por un proxy, que puede llevarlo a un modelo de solo
 * texto); los demás agentes (OpenCode con un modelo de solo texto, DeepSeek, los locales y los de la nube) reciben solo la ruta y no
 * las ven: a ellos se les da el texto que la app lee con su OCR.
 */
export const agentSeesImages = (agent: string, viaProxy = false): boolean => agent === 'claude' && !viaProxy;

const ATTACH_HEADER = 'Archivos adjuntos en el proyecto (ábrelos con tus herramientas; las imágenes se pueden ver):';
/** La misma lista cuando lleva videos: ningún agente abre un video directo; la app ya sacó de él lo que hay (al final del mensaje). */
const ATTACH_HEADER_VIDEO = 'Archivos adjuntos en el proyecto (ábrelos con tus herramientas; las imágenes se pueden ver; los videos no se abren directos: usa lo que la app sacó de ellos, al final de este mensaje):';
const OCR_HEADER = 'Texto que la app leyó de esas imágenes con su propio OCR (si tu modelo no admite imágenes no intentes abrirlas: usa este texto; puede tener errores de lectura):';
export const VIDEO_HEADER = 'Lo que la app sacó de los videos adjuntos (fotogramas, su texto por tiempo y el audio; si tu modelo ve imágenes, abre las hojas de contacto; si no, usa este texto; el OCR y la transcripción pueden tener errores):';

/** Tope de texto leído por imagen y por mensaje: una captura de texto cabe de sobra; un mensaje no se llena con una sola foto. */
export const IMAGE_TEXT_CAP = 4000;
export const IMAGE_TEXT_TOTAL = 10000;

/**
 * El texto leído de una imagen, listo para ir en un mensaje: sin caracteres de control, sin líneas vacías de más y recortado. Las
 * líneas que imitan las cabeceras de este mensaje se quitan, para que lo leído de una imagen no pase por una lista de adjuntos.
 */
export function cleanImageText(raw: string, cap = IMAGE_TEXT_CAP): string {
  const text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .filter((line) => !/^\s*(Archivos adjuntos en el proyecto|Texto que la app leyó|Lo que la app sacó de los videos)/i.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > cap ? `${text.slice(0, cap).trimEnd()}\n… (texto recortado)` : text;
}

/** Un apartado por imagen: su ruta en el proyecto y lo leído (o por qué no hay nada que leer). */
export function imageTextBlock(reads: ImageText[]): string {
  let left = IMAGE_TEXT_TOTAL;
  return reads
    .map((r) => {
      const tag = `[${ATTACH_DIR}/${r.name}]`;
      // Se limpia aquí también: lo que llegue, venga de donde venga, no puede imitar las cabeceras del mensaje.
      const read = r.text === null ? '' : cleanImageText(r.text);
      if (!read) return `${tag} ${r.why ?? 'no se pudo leer'}`;
      if (left <= 0) return `${tag} (el texto leído de las imágenes anteriores ya llenó el mensaje; esta no se incluyó)`;
      const text = read.length > left ? `${read.slice(0, left).trimEnd()}\n… (texto recortado)` : read;
      left -= text.length;
      return `${tag}\n${text}`;
    })
    .join('\n');
}

/**
 * Lo leído de los adjuntos, como va al final del mensaje: el texto de las imágenes (sin cabecera: la pone `joinImageTexts`) y, si
 * hay videos, su apartado con su propia cabecera. Es lo que devuelven `splitImageTexts` (como `block`) e `imageTextsOfRequest`.
 */
export function readsBlock(images: string, videos: string): string {
  if (!videos) return images;
  return images ? `${images}\n\n${VIDEO_HEADER}\n${videos}` : `${VIDEO_HEADER}\n${videos}`;
}

/** El mensaje con lo leído de sus adjuntos (si lo hay) después de todo lo demás. `block` es el de `readsBlock`. */
export function joinImageTexts(message: string, block: string): string {
  if (!block) return message;
  return block.startsWith(`${VIDEO_HEADER}\n`) ? `${message}\n\n${block}` : `${message}\n\n${OCR_HEADER}\n${block}`;
}

/**
 * Separa lo leído de los adjuntos (siempre va al final y no es del usuario): el mensaje sin ello y lo leído aparte (`block`, el
 * formato de `readsBlock`). Las cabeceras verdaderas son las últimas, porque `cleanImageText` quita de lo leído cualquier línea que
 * las imite. Van en orden fijo (lista de adjuntos, imágenes, videos): una cabecera antes de la lista es texto del usuario.
 */
export function splitImageTexts(text: string): { message: string; block: string } {
  const at = (header: string) => text.lastIndexOf(`\n\n${header}\n`);
  const list = Math.max(at(ATTACH_HEADER), at(ATTACH_HEADER_VIDEO));
  const ocr = at(OCR_HEADER);
  const video = at(VIDEO_HEADER);
  if (ocr > list) return { message: text.slice(0, ocr), block: text.slice(ocr + OCR_HEADER.length + 3) };
  if (video > list) return { message: text.slice(0, video), block: text.slice(video + 2) };
  return { message: text, block: '' };
}

/**
 * El mensaje con la lista de adjuntos al final y, después, lo que la app leyó de ellos: el texto de sus imágenes (`reads`) y el
 * apartado de sus videos (`videos`, ya armado por `videoTextBlock`).
 */
export function withAttachments(text: string, names: string[], reads: ImageText[] = [], videos = ''): string {
  if (!names.length) return text;
  const list = names.map((n) => `${ATTACH_DIR}/${n}`).join('\n');
  const header = names.some(isVideoFile) ? ATTACH_HEADER_VIDEO : ATTACH_HEADER;
  return joinImageTexts(`${text.trim() || 'Mira lo que adjunto.'}\n\n${header}\n${list}`, readsBlock(reads.length ? imageTextBlock(reads) : '', videos));
}

/** Separa un mensaje enviado con `withAttachments`: el texto del usuario y las rutas (relativas al proyecto) de sus adjuntos. */
export function splitAttachments(text: string): { body: string; files: string[] } {
  const { message } = splitImageTexts(text);
  const plain = message.lastIndexOf(ATTACH_HEADER);
  const withVideo = message.lastIndexOf(ATTACH_HEADER_VIDEO);
  const header = withVideo > plain ? ATTACH_HEADER_VIDEO : ATTACH_HEADER;
  const at = Math.max(plain, withVideo);
  if (at < 0) return { body: message, files: [] };
  const files = message
    .slice(at + header.length)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!files.length || !files.every((f) => f.startsWith(`${ATTACH_DIR}/`))) return { body: message, files: [] };
  return { body: message.slice(0, at).trim(), files };
}

export const isImageFile = (name: string): boolean => /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(name);

/** Videos que la app sabe leer (fotogramas con ffmpeg en Debian y el audio con el dictado). */
export const isVideoFile = (name: string): boolean => /\.(mp4|mov|m4v|mkv|webm|3gp|avi)$/i.test(name);

/** Los nombres (dentro de la carpeta de adjuntos) de las imágenes que lleva un mensaje ya enviado. */
export const imageAttachments = (text: string): string[] => splitAttachments(text).files.filter(isImageFile).map((f) => f.slice(ATTACH_DIR.length + 1));

/** Los nombres (dentro de la carpeta de adjuntos) de los videos que lleva un mensaje ya enviado. */
export const videoAttachments = (text: string): string[] => splitAttachments(text).files.filter(isVideoFile).map((f) => f.slice(ATTACH_DIR.length + 1));

/** Lo que se eligió con «Archivo» en el chat: las imágenes van al modelo de visión y el resto se lee como documento. */
export function splitPicked<T extends { name: string }>(files: T[]): { images: T[]; documents: T[] } {
  const images = files.filter((f) => isImageFile(f.name));
  return { images, documents: files.filter((f) => !images.includes(f)) };
}
