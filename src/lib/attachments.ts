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
}

/**
 * Claude Code abre las imágenes con su herramienta de lectura (salvo que pase por un proxy, que puede llevarlo a un modelo de solo
 * texto); los demás agentes (OpenCode con un modelo de solo texto, DeepSeek, los locales y los de la nube) reciben solo la ruta y no
 * las ven: a ellos se les da el texto que la app lee con su OCR.
 */
export const agentSeesImages = (agent: string, viaProxy = false): boolean => agent === 'claude' && !viaProxy;

const ATTACH_HEADER = 'Archivos adjuntos en el proyecto (ábrelos con tus herramientas; las imágenes se pueden ver):';
const OCR_HEADER = 'Texto que la app leyó de esas imágenes con su propio OCR (si tu modelo no admite imágenes no intentes abrirlas: usa este texto; puede tener errores de lectura):';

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
    .filter((line) => !/^\s*(Archivos adjuntos en el proyecto|Texto que la app leyó)/i.test(line))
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

/** El mensaje con el texto leído de sus imágenes (si lo hay) después de todo lo demás. */
export const joinImageTexts = (message: string, block: string): string => (block ? `${message}\n\n${OCR_HEADER}\n${block}` : message);

/**
 * Separa el texto leído de las imágenes (siempre va al final y no es del usuario): el mensaje sin él y el texto aparte. La última
 * cabecera es la verdadera, porque `cleanImageText` quita de lo leído cualquier línea que la imite.
 */
export function splitImageTexts(text: string): { message: string; block: string } {
  const at = text.lastIndexOf(`\n\n${OCR_HEADER}\n`);
  return at < 0 ? { message: text, block: '' } : { message: text.slice(0, at), block: text.slice(at + OCR_HEADER.length + 3) };
}

/** El mensaje con la lista de adjuntos al final y, si la app leyó el texto de sus imágenes, ese texto después de la lista. */
export function withAttachments(text: string, names: string[], reads: ImageText[] = []): string {
  if (!names.length) return text;
  const list = names.map((n) => `${ATTACH_DIR}/${n}`).join('\n');
  return joinImageTexts(`${text.trim() || 'Mira lo que adjunto.'}\n\n${ATTACH_HEADER}\n${list}`, reads.length ? imageTextBlock(reads) : '');
}

/** Separa un mensaje enviado con `withAttachments`: el texto del usuario y las rutas (relativas al proyecto) de sus adjuntos. */
export function splitAttachments(text: string): { body: string; files: string[] } {
  const { message } = splitImageTexts(text);
  const at = message.lastIndexOf(ATTACH_HEADER);
  if (at < 0) return { body: message, files: [] };
  const files = message
    .slice(at + ATTACH_HEADER.length)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!files.length || !files.every((f) => f.startsWith(`${ATTACH_DIR}/`))) return { body: message, files: [] };
  return { body: message.slice(0, at).trim(), files };
}

export const isImageFile = (name: string): boolean => /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(name);

/** Los nombres (dentro de la carpeta de adjuntos) de las imágenes que lleva un mensaje ya enviado. */
export const imageAttachments = (text: string): string[] => splitAttachments(text).files.filter(isImageFile).map((f) => f.slice(ATTACH_DIR.length + 1));

/** Lo que se eligió con «Archivo» en el chat: las imágenes van al modelo de visión y el resto se lee como documento. */
export function splitPicked<T extends { name: string }>(files: T[]): { images: T[]; documents: T[] } {
  const images = files.filter((f) => isImageFile(f.name));
  return { images, documents: files.filter((f) => !images.includes(f)) };
}
